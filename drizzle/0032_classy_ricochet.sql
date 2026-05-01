ALTER TABLE "companies" ADD COLUMN "portal_token" text;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "portal_last_viewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "public_token" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "public_viewed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "companies_portal_token_unique" ON "companies" USING btree ("portal_token");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_public_token_unique" ON "invoices" USING btree ("public_token");