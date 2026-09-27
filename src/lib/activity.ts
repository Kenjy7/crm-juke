import "server-only";
import type { db } from "@/lib/db";
import { activities } from "@/lib/db/schema";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

type Verb =
  | "created"
  | "updated"
  | "deleted"
  | "restored"
  | "stage_changed"
  | "completed"
  | "note_added"
  | "assigned";

type ObjectType =
  | "contact"
  | "company"
  | "deal"
  | "task"
  | "note"
  | "quote"
  | "invoice"
  | "ticket";

export async function logActivity(
  tx: Tx,
  params: {
    workspaceId: string;
    actorId: string | null;
    verb: Verb;
    objectType: ObjectType;
    objectId: string;
    metadata?: Record<string, unknown>;
  },
) {
  await tx.insert(activities).values({
    workspaceId: params.workspaceId,
    actorId: params.actorId,
    verb: params.verb,
    objectType: params.objectType,
    objectId: params.objectId,
    metadata: params.metadata ?? {},
  });
}
