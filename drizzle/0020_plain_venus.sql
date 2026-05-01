CREATE TYPE "public"."email_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."email_status" AS ENUM('received', 'sent', 'delivered', 'bounced', 'failed');--> statement-breakpoint
CREATE TABLE "email_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"direction" "email_direction" NOT NULL,
	"status" "email_status",
	"message_id" text,
	"in_reply_to" text,
	"thread_key" text,
	"from_email" text NOT NULL,
	"from_name" text,
	"to_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"cc_emails" text[] DEFAULT '{}'::text[] NOT NULL,
	"subject" text,
	"text_body" text,
	"html_body" text,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"contact_id" uuid,
	"company_id" uuid,
	"deal_id" uuid,
	"user_id" uuid,
	"read_at" timestamp with time zone,
	"error" text,
	"raw_provider" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_messages" ADD CONSTRAINT "email_messages_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_messages_workspace_id_sent_at_index" ON "email_messages" USING btree ("workspace_id","sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "email_messages_workspace_id_contact_id_sent_at_index" ON "email_messages" USING btree ("workspace_id","contact_id","sent_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "email_messages_workspace_id_thread_key_index" ON "email_messages" USING btree ("workspace_id","thread_key");--> statement-breakpoint
CREATE UNIQUE INDEX "email_messages_workspace_message_id_unique" ON "email_messages" USING btree ("workspace_id","message_id");