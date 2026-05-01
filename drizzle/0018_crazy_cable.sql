CREATE TYPE "public"."peppol_status" AS ENUM('queued', 'sent', 'delivered', 'failed');--> statement-breakpoint
CREATE TYPE "public"."subscription_interval" AS ENUM('weekly', 'monthly', 'quarterly', 'yearly');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('active', 'paused', 'ended');--> statement-breakpoint
CREATE TABLE "recurring_invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recurring_invoice_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"description" text NOT NULL,
	"quantity" numeric(12, 3) NOT NULL,
	"unit_price_cents" bigint NOT NULL,
	"vat_rate" numeric(5, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recurring_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"title" text,
	"status" "subscription_status" DEFAULT 'active' NOT NULL,
	"interval" "subscription_interval" NOT NULL,
	"interval_count" integer DEFAULT 1 NOT NULL,
	"currency" char(3) DEFAULT 'EUR' NOT NULL,
	"payment_terms" text,
	"due_days" integer DEFAULT 30 NOT NULL,
	"company_id" uuid,
	"contact_id" uuid,
	"deal_id" uuid,
	"notes" text,
	"subtotal_cents" bigint DEFAULT 0 NOT NULL,
	"vat_cents" bigint DEFAULT 0 NOT NULL,
	"total_cents" bigint DEFAULT 0 NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"next_run_date" date NOT NULL,
	"last_run_at" timestamp with time zone,
	"auto_send" boolean DEFAULT false NOT NULL,
	"issued_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "stripe_checkout_session_id" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "stripe_payment_intent_id" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "stripe_payment_link_url" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "recurring_invoice_id" uuid;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "peppol_status" "peppol_status";--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "peppol_message_id" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "peppol_sent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "peppol_error" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "stripe_account_id" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "stripe_publishable_key" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "peppol_endpoint_id" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "peppol_endpoint_scheme" text;--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "peppol_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_invoice_lines" ADD CONSTRAINT "recurring_invoice_lines_recurring_invoice_id_recurring_invoices_id_fk" FOREIGN KEY ("recurring_invoice_id") REFERENCES "public"."recurring_invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recurring_invoices" ADD CONSTRAINT "recurring_invoices_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recurring_invoice_lines_recurring_invoice_id_index" ON "recurring_invoice_lines" USING btree ("recurring_invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "recurring_invoice_lines_position_unique" ON "recurring_invoice_lines" USING btree ("recurring_invoice_id","position");--> statement-breakpoint
CREATE INDEX "recurring_invoices_workspace_id_index" ON "recurring_invoices" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "recurring_invoices_workspace_id_status_next_run_date_index" ON "recurring_invoices" USING btree ("workspace_id","status","next_run_date");--> statement-breakpoint
CREATE INDEX "recurring_invoices_company_id_index" ON "recurring_invoices" USING btree ("company_id");