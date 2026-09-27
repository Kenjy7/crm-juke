CREATE TYPE "public"."attachment_category" AS ENUM('quote', 'contract', 'invoice', 'other');--> statement-breakpoint
CREATE TYPE "public"."interaction_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."note_kind" AS ENUM('note', 'call', 'whatsapp', 'sms', 'meeting');--> statement-breakpoint
ALTER TABLE "attachments" ADD COLUMN "category" "attachment_category" DEFAULT 'other' NOT NULL;--> statement-breakpoint
ALTER TABLE "companies" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "kind" "note_kind" DEFAULT 'note' NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "direction" "interaction_direction";--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "occurred_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "notes" ADD COLUMN "duration_minutes" integer;--> statement-breakpoint
-- Existing notes were written when they happened; keep their place in the timeline.
UPDATE "notes" SET "occurred_at" = "created_at";
