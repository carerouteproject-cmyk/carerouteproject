/**
 * Business rules of Riverbend Pharmacy.
 *
 * Pure functions only: the pharmacy's API routes load products and counts from
 * Postgres and pass them here, so the page's own form, its assistant and partner sites
 * all follow the same rules.
 *
 * An order names products, quantities, a zone and a delivery window. The visitor's
 * name, phone and street address are typed only on the pharmacy's own form or window.
 * Prescription medicines are reserved, never handed over, until the pharmacist checks
 * the prescription in person: the site stores no prescription or medical data.
 */
import { z } from "zod";
import { ZONE_IDS, type ZoneId } from "./city";
import { addDays, clockMinutes, isIsoDate, serviceClock, serviceTime, today } from "./dates";
import { checkFullName, checkPhone } from "./people";
import { refuse, succeed, type Refusal, type Result } from "./result";

/** Public facts about the pharmacy. Fictional. */
export const PHARMACY_FACTS = {
  name: "Riverbend Pharmacy",
  zoneId: "old-town",
  address: "45 Market Street, Old Town, Riverbend",
  phone: "+1 555 0100 4000",
  openingHours: "Monday to Saturday, 8:00 AM to 8:00 PM. Closed on Sundays.",
  accessibility: "Step-free entrance, a lowered counter, a seat while you wait, and large-print labels on request.",
  prescriptionPolicy:
    "Prescription medicines are reserved with your order. The pharmacist checks your prescription when you pick them up, or the driver brings them only after the pharmacist has called you.",
} as const;

/** Prefix of every order code, such as "PH-7KQ2M9". */
export const ORDER_CODE_PREFIX = "PH";

/** How many days ahead an order can be scheduled. */
export const ORDER_HORIZON_DAYS = 14;

/** Pickup orders are ready this long after they are placed. */
export const PICKUP_READY_MINUTES = 60;

/** Store hours for pickups (the store closes at 20:00). */
export const STORE_OPENS = "08:00";
export const STORE_CLOSES = "20:00";

/** A delivery window must start at least this long after the order. */
export const DELIVERY_LEAD_MINUTES = 120;

/** Deliveries one zone can receive in one window. */
export const DELIVERIES_PER_WINDOW = 3;

/** Flat delivery fee, in cents; free from FREE_DELIVERY_FROM_CENTS of items. */
export const DELIVERY_FEE_CENTS = 499;
export const FREE_DELIVERY_FROM_CENTS = 3500;

/** Order size limits. */
export const MAX_ORDER_LINES = 10;
export const MAX_QUANTITY = 5;

/** Longest address and note the forms accept. */
export const ADDRESS_MAX_LENGTH = 120;
export const NOTE_MAX_LENGTH = 300;

/** Delivery windows, by id: start and end, 24-hour local time. */
export const DELIVERY_WINDOWS = {
  morning: { start: "09:00", end: "12:00", label: "9:00 AM to 12:00 PM" },
  midday: { start: "12:00", end: "15:00", label: "12:00 PM to 3:00 PM" },
  afternoon: { start: "15:00", end: "18:00", label: "3:00 PM to 6:00 PM" },
} as const;

/** A delivery window id. */
export type DeliveryWindowId = keyof typeof DELIVERY_WINDOWS;

/** Every window id, for schemas. */
export const DELIVERY_WINDOW_IDS = Object.keys(DELIVERY_WINDOWS) as [DeliveryWindowId, ...DeliveryWindowId[]];

/** The product fields the rules need (a row of pharmacy.products). */
export interface ProductRecord {
  id: string;
  name: string;
  requiresPrescription: boolean;
  priceCents: number;
  stock: number;
}

/** An order request: products, quantities and how it reaches the visitor. No personal data. */
export const orderQuoteSchema = z.object({
  items: z
    .array(z.object({ productId: z.string().min(1).max(60), quantity: z.number().int().min(1).max(MAX_QUANTITY) }))
    .min(1)
    .max(MAX_ORDER_LINES),
  fulfillment: z.enum(["pickup", "delivery"]),
  /** The pickup or delivery date, YYYY-MM-DD. */
  date: z.string(),
  /** Delivery only. */
  deliveryZone: z.enum(ZONE_IDS).optional(),
  /** Delivery only. */
  deliveryWindow: z.enum(DELIVERY_WINDOW_IDS).optional(),
});

/** A parsed order request. */
export type OrderQuoteInput = z.infer<typeof orderQuoteSchema>;

/** An order: the request plus what only the visitor types on the pharmacy's site. */
export const orderSchema = orderQuoteSchema.extend({
  fullName: z.string(),
  phone: z.string(),
  /** Delivery only; ignored for pickups. */
  address: z.string().default(""),
  note: z.string().max(NOTE_MAX_LENGTH).default(""),
});

/** A parsed order. */
export type OrderInput = z.infer<typeof orderSchema>;

/** One priced line of an order. */
export interface OrderLine {
  productId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
  requiresPrescription: boolean;
}

/** The priced, scheduled order the rules work out. */
export interface OrderPlan {
  lines: OrderLine[];
  itemsCents: number;
  feeCents: number;
  totalCents: number;
  needsPrescriptionCheck: boolean;
  fulfillment: "pickup" | "delivery";
  date: string;
  /** Pickup: when the order is ready. Delivery: when the window starts. */
  readyAt: Date;
  /** Delivery only: when the window ends. */
  windowEndsAt: Date | null;
  deliveryZone: ZoneId | null;
  deliveryWindow: DeliveryWindowId | null;
}

/** Sunday, in getUTCDay() numbering at noon UTC. */
const SUNDAY = 0;

/**
 * Check that the pharmacy serves on a day: a real date, soon enough, and not a Sunday.
 *
 * @param date - The day, YYYY-MM-DD.
 * @param now - The current instant.
 */
function checkServiceDay(date: string, now: Date): Result<object> {
  if (!isIsoDate(date)) {
    return refuse("The date must be a real date in the form YYYY-MM-DD.", "date");
  }
  const first = today(now).date;
  if (date < first) {
    return refuse(`The date must be today (${first}) or later.`, "date");
  }
  if (date > addDays(first, ORDER_HORIZON_DAYS)) {
    return refuse(`Orders can be scheduled up to ${addDays(first, ORDER_HORIZON_DAYS)}.`, "date");
  }
  if (new Date(`${date}T12:00:00Z`).getUTCDay() === SUNDAY) {
    return refuse("The pharmacy is closed on Sundays, so there are no pickups or deliveries. Choose another day.", "date");
  }
  return succeed({});
}

/**
 * Check a delivery's day and window, and work out when it starts and ends.
 *
 * @param date - The day, YYYY-MM-DD.
 * @param deliveryWindow - The window's id.
 * @param now - The current instant.
 */
function checkDeliveryTime(date: string, deliveryWindow: DeliveryWindowId, now: Date): Result<{ startsAt: Date; endsAt: Date }> {
  const day = checkServiceDay(date, now);
  if (!day.ok) {
    return day;
  }
  const window = DELIVERY_WINDOWS[deliveryWindow];
  const startsAt = serviceTime(date, window.start);
  if (startsAt.getTime() < now.getTime() + DELIVERY_LEAD_MINUTES * 60_000) {
    return refuse(`Delivery windows must start at least ${DELIVERY_LEAD_MINUTES / 60} hours from now. Choose a later window or day.`, "deliveryWindow");
  }
  return succeed({ startsAt, endsAt: serviceTime(date, window.end) });
}

/**
 * Work out an order's lines, price and schedule, and check them against the rules and
 * the stock. Changes nothing; delivery capacity is checked separately, against orders.
 *
 * @param input - The parsed request.
 * @param products - The products the order names, by id; a missing id is refused.
 * @param now - The current instant; injectable for tests.
 * @returns The plan, or a refusal that names the field.
 */
export function planOrder(input: OrderQuoteInput, products: ReadonlyMap<string, ProductRecord>, now: Date = new Date()): Result<{ plan: OrderPlan }> {
  // Merge repeated products, so stock is checked against the total.
  const quantities = new Map<string, number>();
  for (const item of input.items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  const lines: OrderLine[] = [];
  for (const [productId, quantity] of quantities) {
    const product = products.get(productId);
    if (!product) {
      return refuse(`There is no product with id "${productId}". Search the medicines again.`, "items");
    }
    if (quantity > MAX_QUANTITY) {
      return refuse(`At most ${MAX_QUANTITY} of ${product.name} per order.`, "items");
    }
    if (product.stock < quantity) {
      return refuse(
        product.stock === 0 ? `${product.name} is out of stock.` : `Only ${product.stock} of ${product.name} left in stock.`,
        "items",
      );
    }
    lines.push({ productId, name: product.name, quantity, unitPriceCents: product.priceCents, requiresPrescription: product.requiresPrescription });
  }

  const day = checkServiceDay(input.date, now);
  if (!day.ok) {
    return day;
  }

  const itemsCents = lines.reduce((sum, line) => sum + line.unitPriceCents * line.quantity, 0);
  const needsPrescriptionCheck = lines.some((line) => line.requiresPrescription);
  const base = { lines, itemsCents, needsPrescriptionCheck, date: input.date };

  if (input.fulfillment === "pickup") {
    // Ready an hour after ordering, or when the store opens that day, whichever is later.
    const opens = serviceTime(input.date, STORE_OPENS);
    const soonest = new Date(now.getTime() + PICKUP_READY_MINUTES * 60_000);
    const readyAt = soonest > opens ? soonest : opens;
    if (clockMinutes(serviceClock(readyAt)) >= clockMinutes(STORE_CLOSES) || serviceTime(input.date, STORE_CLOSES) <= readyAt) {
      return refuse("It is too late to have this order ready today. Choose tomorrow or another day.", "date");
    }
    return succeed({
      plan: { ...base, feeCents: 0, totalCents: itemsCents, fulfillment: "pickup", readyAt, windowEndsAt: null, deliveryZone: null, deliveryWindow: null },
    });
  }

  if (!input.deliveryZone) {
    return refuse("Choose the zone to deliver to.", "deliveryZone");
  }
  if (!input.deliveryWindow) {
    return refuse("Choose a delivery window: morning, midday or afternoon.", "deliveryWindow");
  }
  const when = checkDeliveryTime(input.date, input.deliveryWindow, now);
  if (!when.ok) {
    return when;
  }
  const feeCents = itemsCents >= FREE_DELIVERY_FROM_CENTS ? 0 : DELIVERY_FEE_CENTS;
  return succeed({
    plan: {
      ...base,
      feeCents,
      totalCents: itemsCents + feeCents,
      fulfillment: "delivery",
      readyAt: when.startsAt,
      windowEndsAt: when.endsAt,
      deliveryZone: input.deliveryZone,
      deliveryWindow: input.deliveryWindow,
    },
  });
}

/**
 * Check a delivery window still has room in its zone.
 *
 * @param plan - The planned order.
 * @param deliveriesBooked - Orders already booked for the plan's zone, date and window.
 */
export function checkDeliveryCapacity(plan: Pick<OrderPlan, "fulfillment">, deliveriesBooked: number): Result<object> {
  if (plan.fulfillment === "delivery" && deliveriesBooked >= DELIVERIES_PER_WINDOW) {
    return refuse("That delivery window is full in this zone. Choose another window or day, or pick up at the store.", "deliveryWindow");
  }
  return succeed({});
}

/**
 * Check a whole order: the plan, then the visitor's details. Changes nothing.
 *
 * @param input - The parsed order.
 * @param products - The products the order names, by id.
 * @param now - The current instant; injectable for tests.
 * @returns The normalized order and its plan, or a refusal.
 */
export function checkOrder(
  input: OrderInput,
  products: ReadonlyMap<string, ProductRecord>,
  now: Date = new Date(),
): Result<{ order: OrderInput; plan: OrderPlan }> | Refusal {
  const planned = planOrder(input, products, now);
  if (!planned.ok) {
    return planned;
  }
  let address = "";
  if (planned.plan.fulfillment === "delivery") {
    address = input.address.trim().replace(/\s+/g, " ");
    if (address.length < 5) {
      return refuse("Please enter the delivery address, with the street and number.", "address");
    }
    if (address.length > ADDRESS_MAX_LENGTH) {
      return refuse(`The address can have at most ${ADDRESS_MAX_LENGTH} characters.`, "address");
    }
  }
  const name = checkFullName(input.fullName, "customer");
  if (!name.ok) {
    return name;
  }
  const phone = checkPhone(input.phone);
  if (!phone.ok) {
    return phone;
  }
  return succeed({
    order: { ...input, fullName: name.value, phone: phone.value, address, note: input.note.trim() },
    plan: planned.plan,
  });
}

/** Input of a delivery change: the order's code, and its new day and window. */
export const deliveryChangeSchema = z.object({
  code: z.string().min(4).max(24),
  date: z.string(),
  deliveryWindow: z.enum(DELIVERY_WINDOW_IDS),
});

/** A parsed delivery change. */
export type DeliveryChangeInput = z.infer<typeof deliveryChangeSchema>;

/**
 * Check a placed order's new delivery time. Changes nothing; the window's room is checked
 * separately, against orders. The products and the price stay as they were ordered.
 *
 * @param input - The new day and window.
 * @param order - The order, or null when no order has the code.
 * @param now - The current instant; injectable for tests.
 */
export function planDeliveryChange(
  input: DeliveryChangeInput,
  order: { fulfillment: string; readyAt: Date } | null,
  now: Date = new Date(),
): Result<{ readyAt: Date; windowEndsAt: Date }> {
  if (order === null) {
    return refuse("No order has that code.", "code");
  }
  if (order.fulfillment !== "delivery") {
    return refuse("That order is a pickup: collect it any time the store is open.", "code");
  }
  if (order.readyAt <= now) {
    return refuse("That delivery is already on its way, so it cannot be changed.", "code");
  }
  const when = checkDeliveryTime(input.date, input.deliveryWindow, now);
  return when.ok ? succeed({ readyAt: when.startsAt, windowEndsAt: when.endsAt }) : when;
}
