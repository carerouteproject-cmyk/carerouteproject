CREATE SCHEMA "pharmacy";
--> statement-breakpoint
CREATE TABLE "pharmacy"."order_items" (
	"order_id" uuid NOT NULL,
	"product_id" text NOT NULL,
	"quantity" integer NOT NULL,
	"unit_price_cents" integer NOT NULL,
	CONSTRAINT "order_items_order_id_product_id_pk" PRIMARY KEY("order_id","product_id"),
	CONSTRAINT "order_items_quantity_positive" CHECK ("pharmacy"."order_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "pharmacy"."orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"fulfillment" text NOT NULL,
	"service_date" text NOT NULL,
	"ready_at" timestamp with time zone NOT NULL,
	"delivery_zone" text,
	"delivery_window" text,
	"items_cents" integer NOT NULL,
	"fee_cents" integer NOT NULL,
	"total_cents" integer NOT NULL,
	"needs_prescription_check" boolean NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "orders_code_unique" UNIQUE("code"),
	CONSTRAINT "orders_fulfillment_known" CHECK ("pharmacy"."orders"."fulfillment" in ('pickup', 'delivery'))
);
--> statement-breakpoint
CREATE TABLE "pharmacy"."products" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"used_for" text NOT NULL,
	"pack" text NOT NULL,
	"requires_prescription" boolean NOT NULL,
	"price_cents" integer NOT NULL,
	"stock" integer NOT NULL,
	"large_print_label" boolean DEFAULT true NOT NULL,
	CONSTRAINT "products_stock_non_negative" CHECK ("pharmacy"."products"."stock" >= 0),
	CONSTRAINT "products_price_non_negative" CHECK ("pharmacy"."products"."price_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "pharmacy"."order_items" ADD CONSTRAINT "order_items_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "pharmacy"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pharmacy"."order_items" ADD CONSTRAINT "order_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "pharmacy"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_delivery_idx" ON "pharmacy"."orders" USING btree ("delivery_zone","service_date","delivery_window");--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "pharmacy"."products" USING btree ("category");