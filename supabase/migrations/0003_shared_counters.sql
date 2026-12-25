CREATE SCHEMA "guard";
--> statement-breakpoint
CREATE TABLE "guard"."counters" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"hits" integer NOT NULL,
	CONSTRAINT "counters_key_window_start_pk" PRIMARY KEY("key","window_start")
);
