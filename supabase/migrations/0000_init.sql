CREATE SCHEMA "clinic";
--> statement-breakpoint
CREATE TABLE "clinic"."appointments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"slot_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"access_needs" text[] NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic"."doctors" (
	"id" text PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"specialty_id" text NOT NULL,
	"languages" text[] NOT NULL,
	"step_free_room" boolean NOT NULL,
	"floor" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clinic"."slots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"doctor_id" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"is_booked" boolean DEFAULT false NOT NULL,
	CONSTRAINT "slots_duration_positive" CHECK ("clinic"."slots"."duration_minutes" > 0)
);
--> statement-breakpoint
CREATE TABLE "clinic"."specialties" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "appointments_slot_id_slots_id_fk" FOREIGN KEY ("slot_id") REFERENCES "clinic"."slots"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic"."doctors" ADD CONSTRAINT "doctors_specialty_id_specialties_id_fk" FOREIGN KEY ("specialty_id") REFERENCES "clinic"."specialties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinic"."slots" ADD CONSTRAINT "slots_doctor_id_doctors_id_fk" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_code_unique" ON "clinic"."appointments" USING btree ("code");--> statement-breakpoint
CREATE UNIQUE INDEX "appointments_slot_unique" ON "clinic"."appointments" USING btree ("slot_id");--> statement-breakpoint
CREATE INDEX "doctors_specialty_idx" ON "clinic"."doctors" USING btree ("specialty_id");--> statement-breakpoint
CREATE UNIQUE INDEX "slots_doctor_start_unique" ON "clinic"."slots" USING btree ("doctor_id","starts_at");--> statement-breakpoint
CREATE INDEX "slots_search_idx" ON "clinic"."slots" USING btree ("starts_at","is_booked");