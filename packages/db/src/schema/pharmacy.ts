/**
 * Riverbend Pharmacy tables, in their own Postgres schema "pharmacy".
 */
import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const pharmacySchema = pgSchema("pharmacy");

/** Medicines and health products, with live stock. */
export const products = pharmacySchema.table(
  "products",
  {
    /** Stable slug used as the action id, such as "paracetamol-500". */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    /** Such as "pain-relief", for browsing and search. */
    category: text("category").notNull(),
    /** Plain-language use, such as "Pain and fever". */
    usedFor: text("used_for").notNull(),
    /** Pack description, such as "20 tablets". */
    pack: text("pack").notNull(),
    requiresPrescription: boolean("requires_prescription").notNull(),
    priceCents: integer("price_cents").notNull(),
    /** Units on the shelf. Decremented in the same transaction that places an order. */
    stock: integer("stock").notNull(),
    /** Available with a large-print label. */
    largePrintLabel: boolean("large_print_label").notNull().default(true),
  },
  (table) => [
    index("products_category_idx").on(table.category),
    check("products_stock_non_negative", sql`${table.stock} >= 0`),
    check("products_price_non_negative", sql`${table.priceCents} >= 0`),
  ],
);

/**
 * Placed orders. These rows hold personal data (names, phones, addresses): only the
 * pharmacy's own server reads them, and no action returns another person's order.
 */
export const orders = pharmacySchema.table(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Public reference such as "PH-7KQ2M9": the only value an agent may repeat. */
    code: text("code").notNull().unique(),
    /** "pickup" or "delivery". */
    fulfillment: text("fulfillment").notNull(),
    /** The pickup or delivery date, YYYY-MM-DD in the service time zone. */
    serviceDate: text("service_date").notNull(),
    /** Pickup: ready from. Delivery: window start. */
    readyAt: timestamp("ready_at", { withTimezone: true }).notNull(),
    deliveryZone: text("delivery_zone"),
    deliveryWindow: text("delivery_window"),
    itemsCents: integer("items_cents").notNull(),
    feeCents: integer("fee_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    needsPrescriptionCheck: boolean("needs_prescription_check").notNull(),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    address: text("address").notNull().default(""),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Delivery capacity checks count a zone's orders in one window.
    index("orders_delivery_idx").on(table.deliveryZone, table.serviceDate, table.deliveryWindow),
    check("orders_fulfillment_known", sql`${table.fulfillment} in ('pickup', 'delivery')`),
  ],
);

/** The lines of an order, with the price paid. */
export const orderItems = pharmacySchema.table(
  "order_items",
  {
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
  },
  (table) => [primaryKey({ columns: [table.orderId, table.productId] }), check("order_items_quantity_positive", sql`${table.quantity} > 0`)],
);
