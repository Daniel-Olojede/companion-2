CREATE TABLE "companions" (
	"id" serial PRIMARY KEY,
	"companion_id" text NOT NULL,
	"name" text NOT NULL,
	"voice_id" text NOT NULL,
	"archetype" text NOT NULL,
	"fingerprint" text NOT NULL,
	"created_at" timestamp DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX "companions_fingerprint_idx" ON "companions" ("fingerprint");--> statement-breakpoint
CREATE UNIQUE INDEX "companions_companion_id_idx" ON "companions" ("companion_id");