CREATE SCHEMA "transport";
--> statement-breakpoint
CREATE TABLE "transport"."ride_types" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"wheelchair_accessible" boolean NOT NULL,
	"max_passengers" integer NOT NULL,
	"fleet_size" integer NOT NULL,
	"base_fare_cents" integer NOT NULL,
	"per_minute_cents" integer NOT NULL,
	CONSTRAINT "ride_types_positive" CHECK ("transport"."ride_types"."max_passengers" > 0 and "transport"."ride_types"."fleet_size" > 0),
	CONSTRAINT "ride_types_fares" CHECK ("transport"."ride_types"."base_fare_cents" >= 0 and "transport"."ride_types"."per_minute_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "transport"."rides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"ride_type_id" text NOT NULL,
	"from_zone" text NOT NULL,
	"to_zone" text NOT NULL,
	"pickup_at" timestamp with time zone NOT NULL,
	"arrival_at" timestamp with time zone NOT NULL,
	"busy_until" timestamp with time zone NOT NULL,
	"passengers" integer NOT NULL,
	"fare_cents" integer NOT NULL,
	"pickup_address" text NOT NULL,
	"dropoff_address" text NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"assistance" text[] NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rides_times_ordered" CHECK ("transport"."rides"."pickup_at" < "transport"."rides"."arrival_at" and "transport"."rides"."arrival_at" <= "transport"."rides"."busy_until")
);
--> statement-breakpoint
ALTER TABLE "transport"."rides" ADD CONSTRAINT "rides_ride_type_id_ride_types_id_fk" FOREIGN KEY ("ride_type_id") REFERENCES "transport"."ride_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rides_code_unique" ON "transport"."rides" USING btree ("code");--> statement-breakpoint
CREATE INDEX "rides_capacity_idx" ON "transport"."rides" USING btree ("ride_type_id","pickup_at","busy_until");