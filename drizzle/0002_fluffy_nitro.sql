CREATE TYPE "public"."quote_status" AS ENUM('draft', 'sent', 'accepted', 'rejected', 'expired');--> statement-breakpoint
ALTER TYPE "public"."activity_object_type" ADD VALUE 'quote';--> statement-breakpoint
CREATE TABLE "quote_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit_price_cents" bigint NOT NULL,
	"vat_rate" numeric(5, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "quotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"number" text NOT NULL,
	"title" text,
	"status" "quote_status" DEFAULT 'draft' NOT NULL,
	"currency" char(3) DEFAULT 'EUR' NOT NULL,
	"issue_date" date NOT NULL,
	"valid_until" date,
	"company_id" uuid,
	"contact_id" uuid,
	"deal_id" uuid,
	"notes" text,
	"subtotal_cents" bigint DEFAULT 0 NOT NULL,
	"vat_cents" bigint DEFAULT 0 NOT NULL,
	"total_cents" bigint DEFAULT 0 NOT NULL,
	"sent_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"rejected_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_legal_name" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_vat_number" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_email" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_phone" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_website" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_address_line1" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_address_line2" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_postal_code" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_city" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_country" char(2);--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_iban" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "issuer_bic" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "default_currency" char(3) DEFAULT 'EUR' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "default_vat_rate" numeric(5, 2) DEFAULT '21.00' NOT NULL;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "quote_footer_note" text;--> statement-breakpoint
ALTER TABLE "quote_lines" ADD CONSTRAINT "quote_lines_quote_id_quotes_id_fk" FOREIGN KEY ("quote_id") REFERENCES "public"."quotes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "quote_lines_quote_id_index" ON "quote_lines" USING btree ("quote_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quote_lines_quote_position_unique" ON "quote_lines" USING btree ("quote_id","position");--> statement-breakpoint
CREATE INDEX "quotes_workspace_id_index" ON "quotes" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "quotes_workspace_id_deleted_at_index" ON "quotes" USING btree ("workspace_id","deleted_at");--> statement-breakpoint
CREATE INDEX "quotes_workspace_id_status_index" ON "quotes" USING btree ("workspace_id","status");--> statement-breakpoint
CREATE INDEX "quotes_company_id_index" ON "quotes" USING btree ("company_id");--> statement-breakpoint
CREATE INDEX "quotes_deal_id_index" ON "quotes" USING btree ("deal_id");--> statement-breakpoint
CREATE UNIQUE INDEX "quotes_workspace_number_unique" ON "quotes" USING btree ("workspace_id","number");