CREATE TABLE "time_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"deal_id" uuid NOT NULL,
	"date" date NOT NULL,
	"minutes" integer NOT NULL,
	"description" text NOT NULL,
	"hourly_rate_cents" bigint DEFAULT 0 NOT NULL,
	"invoiced_at" timestamp with time zone,
	"invoice_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_entries" ADD CONSTRAINT "time_entries_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "time_entries_workspace_id_date_index" ON "time_entries" USING btree ("workspace_id","date" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "time_entries_deal_id_index" ON "time_entries" USING btree ("deal_id");--> statement-breakpoint
CREATE INDEX "time_entries_user_id_index" ON "time_entries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "time_entries_workspace_id_invoiced_at_index" ON "time_entries" USING btree ("workspace_id","invoiced_at");