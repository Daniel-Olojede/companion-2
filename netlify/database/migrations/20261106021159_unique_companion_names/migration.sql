ALTER TABLE "companions" ADD COLUMN "name_key" text;--> statement-breakpoint
ALTER TABLE "companions" ADD COLUMN "personality_key" text;--> statement-breakpoint
UPDATE "companions" c SET "name_key" = lower(trim(c."name")) WHERE c."id" = (SELECT min(c2."id") FROM "companions" c2 WHERE lower(trim(c2."name")) = lower(trim(c."name")));--> statement-breakpoint
CREATE UNIQUE INDEX "companions_name_key_idx" ON "companions" ("name_key");--> statement-breakpoint
CREATE UNIQUE INDEX "companions_personality_key_idx" ON "companions" ("personality_key");
