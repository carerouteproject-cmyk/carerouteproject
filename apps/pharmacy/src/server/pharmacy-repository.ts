/**
 * Data access for Riverbend Pharmacy. Server-only.
 *
 * Every write goes through the pure rules in @careroute/domain/pharmacy, so the page's
 * own form, its assistant and partner sites all follow the same rules.
 */
import "server-only";
import { and, asc, count, eq, gte, ilike, inArray, lt, ne, or, sql, type SQL } from "drizzle-orm";
import type { BookingFacts } from "@careroute/agent-kit/bookings";
import { getDb, type Database } from "@careroute/db";
import { orderItems, orders, products } from "@careroute/db/schema/pharmacy";
import { ZONE_NAMES, createReferenceCode, describeAmount, describeDay, describeMoment, listZones, refuse, serviceTime, succeed, type Result } from "@careroute/domain";
import {
  DELIVERY_FEE_CENTS,
  DELIVERY_WINDOWS,
  DELIVERY_WINDOW_IDS,
  FREE_DELIVERY_FROM_CENTS,
  ORDER_CODE_PREFIX,
  PHARMACY_FACTS,
  STORE_CLOSES,
  checkDeliveryCapacity,
  checkOrder,
  planDeliveryChange,
  planOrder,
  type DeliveryChangeInput,
  type DeliveryWindowId,
  type OrderInput,
  type OrderPlan,
  type OrderQuoteInput,
  type ProductRecord,
} from "@careroute/domain/pharmacy";
import type { OrderQuote, OrderReceipt, PharmacyInfo, PublicProduct } from "./pharmacy-types";

/** Something that can run a select: the database or an open transaction. */
type Executor = Pick<Database, "select">;

/** Readable product categories. */
const CATEGORIES = [
  { id: "pain-relief", name: "Pain relief" },
  { id: "allergy", name: "Allergy" },
  { id: "eye-care", name: "Eye care" },
  { id: "heart", name: "Heart and blood pressure" },
  { id: "digestive", name: "Digestive health" },
  { id: "vitamins", name: "Vitamins" },
  { id: "devices", name: "Health devices and aids" },
];

/** The most products one search returns. */
const MAX_SEARCH_RESULTS = 20;

/** Below this stock, the exact count is shown so the visitor knows to hurry. */
const LOW_STOCK = 5;

/** Load the public information. */
export function loadInfo(): PharmacyInfo {
  return {
    facts: PHARMACY_FACTS,
    categories: CATEGORIES,
    zones: listZones(),
    deliveryWindows: DELIVERY_WINDOW_IDS.map((id) => ({ id, label: DELIVERY_WINDOWS[id].label })),
    deliveryFee: describeAmount(DELIVERY_FEE_CENTS),
    freeDeliveryFrom: describeAmount(FREE_DELIVERY_FROM_CENTS),
  };
}

/** Describe a product row for the page and agents. */
function describeProduct(row: typeof products.$inferSelect): PublicProduct {
  const availability = row.stock === 0 ? "Out of stock" : row.stock < LOW_STOCK ? `Only ${row.stock} left` : "In stock";
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    usedFor: row.usedFor,
    pack: row.pack,
    requiresPrescription: row.requiresPrescription,
    price: describeAmount(row.priceCents),
    availability,
    inStock: row.stock > 0,
  };
}

/**
 * Search products by words in their name or use, and by category.
 *
 * @param search - Optional words, category and exact ids.
 */
export async function searchProducts(search: { query?: string; category?: string; ids?: string[] }): Promise<{ ok: true; products: PublicProduct[] }> {
  const filters: SQL[] = [];
  const words = (search.query ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 5);
  for (const word of words) {
    // Escape LIKE wildcards in what the visitor typed.
    const pattern = `%${word.replace(/[\\%_]/g, (match) => `\\${match}`)}%`;
    filters.push(or(ilike(products.name, pattern), ilike(products.usedFor, pattern)) as SQL);
  }
  if (search.ids?.length) {
    filters.push(inArray(products.id, search.ids));
  }
  if (search.category) {
    filters.push(eq(products.category, search.category));
  }
  const rows = await getDb()
    .select()
    .from(products)
    .where(filters.length ? and(...filters) : undefined)
    .orderBy(asc(products.name))
    .limit(MAX_SEARCH_RESULTS);
  return { ok: true, products: rows.map(describeProduct) };
}

/**
 * Load the products an order names, by id.
 *
 * @param input - The order request.
 * @param executor - The database or an open transaction.
 * @param lock - Lock the rows until the transaction ends (when placing the order).
 */
async function loadProducts(input: OrderQuoteInput, executor: Executor = getDb(), lock = false): Promise<Map<string, ProductRecord>> {
  const ids = [...new Set(input.items.map((item) => item.productId))];
  const query = executor.select().from(products).where(inArray(products.id, ids));
  const rows = lock ? await query.for("update") : await query;
  return new Map(rows.map((row) => [row.id, row]));
}

/**
 * Count orders already booked for a delivery plan's zone, date and window.
 *
 * @param plan - The planned order.
 * @param executor - The database or an open transaction.
 * @param exceptCode - An order to leave out: the one being changed.
 */
async function deliveriesBooked(
  plan: Pick<OrderPlan, "fulfillment" | "deliveryZone" | "deliveryWindow" | "date">,
  executor: Executor = getDb(),
  exceptCode = "",
): Promise<number> {
  if (plan.fulfillment !== "delivery" || !plan.deliveryZone || !plan.deliveryWindow) {
    return 0;
  }
  const [row] = await executor
    .select({ total: count() })
    .from(orders)
    .where(and(eq(orders.deliveryZone, plan.deliveryZone), eq(orders.serviceDate, plan.date), eq(orders.deliveryWindow, plan.deliveryWindow), ne(orders.code, exceptCode)));
  return row?.total ?? 0;
}

/** Describe a plan for the visitor and the agent: no personal data. */
function describePlan(plan: OrderPlan): OrderQuote {
  const day = describeDay(plan.date).label;
  const when =
    plan.fulfillment === "pickup"
      ? `Ready for pickup from ${describeMoment(plan.readyAt).label}`
      : `Delivery on ${day}, ${plan.deliveryWindow ? DELIVERY_WINDOWS[plan.deliveryWindow].label : ""}`;
  return {
    lines: plan.lines.map((line) => ({
      productId: line.productId,
      name: line.name,
      quantity: line.quantity,
      unitPrice: describeAmount(line.unitPriceCents),
      requiresPrescription: line.requiresPrescription,
    })),
    items: describeAmount(plan.itemsCents),
    fee: describeAmount(plan.feeCents),
    total: describeAmount(plan.totalCents),
    fulfillment: plan.fulfillment,
    when,
    readyAt: describeMoment(plan.readyAt),
    deliveryZone: plan.deliveryZone ? ZONE_NAMES[plan.deliveryZone] : null,
    needsPrescriptionCheck: plan.needsPrescriptionCheck,
    prescriptionNote: plan.needsPrescriptionCheck ? PHARMACY_FACTS.prescriptionPolicy : null,
  };
}

/**
 * Price and schedule an order and check stock and delivery room. Changes nothing.
 *
 * @param input - The parsed request.
 * @param now - The current instant; injectable for tests.
 */
export async function quoteOrder(input: OrderQuoteInput, now: Date = new Date()): Promise<Result<{ quote: OrderQuote }>> {
  const planned = planOrder(input, await loadProducts(input), now);
  if (!planned.ok) {
    return planned;
  }
  const capacity = checkDeliveryCapacity(planned.plan, await deliveriesBooked(planned.plan));
  if (!capacity.ok) {
    return capacity;
  }
  return succeed({ quote: describePlan(planned.plan) });
}

/**
 * Place an order. The product rows are locked, stock is taken and the order inserted in
 * one transaction; an advisory lock per zone, date and window serializes deliveries.
 *
 * @param input - The parsed order.
 * @param now - The current instant; injectable for tests.
 */
export async function placeOrder(input: OrderInput, now: Date = new Date()): Promise<Result<{ receipt: OrderReceipt }>> {
  return getDb().transaction(async (tx) => {
    if (input.fulfillment === "delivery") {
      const key = `pharmacy:${input.deliveryZone}:${input.date}:${input.deliveryWindow}`;
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
    }
    const checked = checkOrder(input, await loadProducts(input, tx, true), now);
    if (!checked.ok) {
      return checked;
    }
    const { order, plan } = checked;
    const capacity = checkDeliveryCapacity(plan, await deliveriesBooked(plan, tx));
    if (!capacity.ok) {
      return capacity;
    }
    for (const line of plan.lines) {
      // The rows are locked and checked; the guard is a last line of defence.
      await tx
        .update(products)
        .set({ stock: sql`${products.stock} - ${line.quantity}` })
        .where(and(eq(products.id, line.productId), gte(products.stock, line.quantity)));
    }
    const code = createReferenceCode(ORDER_CODE_PREFIX);
    const [inserted] = await tx
      .insert(orders)
      .values({
        code,
        fulfillment: plan.fulfillment,
        serviceDate: plan.date,
        readyAt: plan.readyAt,
        deliveryZone: plan.deliveryZone,
        deliveryWindow: plan.deliveryWindow,
        itemsCents: plan.itemsCents,
        feeCents: plan.feeCents,
        totalCents: plan.totalCents,
        needsPrescriptionCheck: plan.needsPrescriptionCheck,
        fullName: order.fullName,
        phone: order.phone,
        address: order.address,
        note: order.note,
      })
      .returning({ id: orders.id });
    if (!inserted) {
      throw new Error("The order was not inserted.");
    }
    await tx.insert(orderItems).values(
      plan.lines.map((line) => ({ orderId: inserted.id, productId: line.productId, quantity: line.quantity, unitPriceCents: line.unitPriceCents })),
    );
    return succeed({
      receipt: {
        code,
        ...describePlan(plan),
        where: plan.fulfillment === "pickup" ? PHARMACY_FACTS.address : "The delivery address you gave",
      },
    });
  });
}

/** The words for a delivery's day and window. */
function deliveryLabel(date: string, window: DeliveryWindowId): string {
  return `${describeDay(date).label}, ${DELIVERY_WINDOWS[window].label}`;
}

/** Whether a stored window id is one the pharmacy still uses. */
function isWindow(value: string | null): value is DeliveryWindowId {
  return DELIVERY_WINDOW_IDS.includes(value as DeliveryWindowId);
}

/**
 * An order's time, for whoever holds its code. Nothing personal.
 *
 * @param code - The order code.
 */
export async function findBooking(code: string): Promise<BookingFacts | null> {
  const [row] = await getDb()
    .select({ fulfillment: orders.fulfillment, date: orders.serviceDate, startsAt: orders.readyAt, window: orders.deliveryWindow })
    .from(orders)
    .where(eq(orders.code, code))
    .limit(1);
  if (!row) {
    return null;
  }
  const delivery = row.fulfillment === "delivery" && isWindow(row.window);
  const ends = delivery ? DELIVERY_WINDOWS[row.window as DeliveryWindowId].end : STORE_CLOSES;
  return { code, kind: delivery ? "delivery" : "pickup", startsAt: row.startsAt, endsAt: serviceTime(row.date, ends) };
}

/**
 * Check a delivery's new time: the rules, then the window's room.
 *
 * @param input - The order's code, new day and window.
 * @param now - The current instant.
 * @param executor - The database or an open transaction.
 */
async function planChange(input: DeliveryChangeInput, now: Date, executor: Executor): Promise<Result<{ readyAt: Date; current: string; next: string }>> {
  const [order] = await executor.select().from(orders).where(eq(orders.code, input.code)).limit(1);
  const planned = planDeliveryChange(input, order ?? null, now);
  if (!planned.ok || !order) {
    return planned.ok ? refuse("No order has that code.", "code") : planned;
  }
  const place = { fulfillment: "delivery", deliveryZone: order.deliveryZone as OrderPlan["deliveryZone"], deliveryWindow: input.deliveryWindow, date: input.date } as const;
  const room = checkDeliveryCapacity(place, await deliveriesBooked(place, executor, input.code));
  if (!room.ok) {
    return room;
  }
  return succeed({
    readyAt: planned.readyAt,
    current: isWindow(order.deliveryWindow) ? deliveryLabel(order.serviceDate, order.deliveryWindow) : "",
    next: deliveryLabel(input.date, input.deliveryWindow),
  });
}

/**
 * Show a delivery as it is and as it would be. Changes nothing.
 *
 * @param input - The order's code, new day and window.
 * @param now - The current instant; injectable for tests.
 */
export async function previewChange(
  input: DeliveryChangeInput,
  now: Date = new Date(),
): Promise<Result<{ current: string; next: string }> & { instead?: { date: string; deliveryWindow: DeliveryWindowId } }> {
  const planned = await planChange(input, now, getDb());
  if (planned.ok) {
    return succeed({ current: planned.current, next: planned.next });
  }
  if (planned.field !== "deliveryWindow") {
    return planned;
  }
  // The next days' windows come first: later the same day the visitor may still be out, and
  // this site does not know. Never the window the delivery already has.
  const [booked] = await getDb().select({ date: orders.serviceDate, window: orders.deliveryWindow }).from(orders).where(eq(orders.code, input.code)).limit(1);
  const noon = new Date(`${input.date}T12:00:00Z`).getTime();
  for (const day of [1, 2, 3, 0]) {
    const date = new Date(noon + day * 86_400_000).toISOString().slice(0, 10);
    for (const deliveryWindow of day ? DELIVERY_WINDOW_IDS : DELIVERY_WINDOW_IDS.slice(DELIVERY_WINDOW_IDS.indexOf(input.deliveryWindow) + 1)) {
      if ((date !== booked?.date || deliveryWindow !== booked.window) && (await planChange({ ...input, date, deliveryWindow }, now, getDb())).ok) {
        return { ...planned, instead: { date, deliveryWindow } };
      }
    }
  }
  return planned;
}

/**
 * Move a delivery to another day or window, with the same lock as an order.
 *
 * @param input - The order's code, new day and window.
 * @param now - The current instant; injectable for tests.
 */
export async function changeDelivery(input: DeliveryChangeInput, now: Date = new Date()): Promise<Result<{ next: string }>> {
  return getDb().transaction(async (tx) => {
    const [order] = await tx.select({ zone: orders.deliveryZone }).from(orders).where(eq(orders.code, input.code)).limit(1);
    const key = `pharmacy:${order?.zone}:${input.date}:${input.deliveryWindow}`;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
    const planned = await planChange(input, now, tx);
    if (!planned.ok) {
      return planned;
    }
    await tx
      .update(orders)
      .set({ serviceDate: input.date, deliveryWindow: input.deliveryWindow, readyAt: planned.readyAt })
      .where(eq(orders.code, input.code));
    return succeed({ next: planned.next });
  });
}

/**
 * Erase the name, phone, address and note of orders that are over.
 *
 * @param before - Orders that were ready before this moment.
 */
export async function erasePersonalDetails(before: Date): Promise<void> {
  await getDb().update(orders).set({ fullName: "", phone: "", address: "", note: "" }).where(and(ne(orders.fullName, ""), lt(orders.readyAt, before)));
}
