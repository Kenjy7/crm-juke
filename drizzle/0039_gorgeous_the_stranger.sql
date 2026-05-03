CREATE TABLE "line_item_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"default_quantity" numeric(12, 3) DEFAULT '1' NOT NULL,
	"default_unit_price_cents" bigint DEFAULT 0 NOT NULL,
	"default_vat_rate" numeric(5, 2) DEFAULT '21.00' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "line_item_templates" ADD CONSTRAINT "line_item_templates_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "line_item_templates_workspace_id_name_index" ON "line_item_templates" USING btree ("workspace_id","name");