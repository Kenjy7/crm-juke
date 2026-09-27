ALTER TABLE "deals" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
CREATE INDEX "deals_workspace_id_owner_id_index" ON "deals" USING btree ("workspace_id","owner_id");--> statement-breakpoint
-- Backfill: the person who created the deal is its first owner. The activity
-- log is the only record of that, so take the earliest "created" entry per
-- deal. Deals created before activity logging (or by a since-removed member)
-- stay unassigned rather than being attributed to the wrong rep.
UPDATE "deals" d
SET "owner_id" = a."actor_id"
FROM (
  SELECT DISTINCT ON ("object_id") "object_id", "actor_id"
  FROM "activities"
  WHERE "object_type" = 'deal'
    AND "verb" = 'created'
    AND "actor_id" IS NOT NULL
  ORDER BY "object_id", "created_at" ASC
) a
WHERE a."object_id" = d."id"
  AND EXISTS (
    SELECT 1 FROM "workspace_members" m
    WHERE m."workspace_id" = d."workspace_id"
      AND m."user_id" = a."actor_id"
  );
