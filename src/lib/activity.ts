import "server-only";
import { activities } from "@/lib/db/schema";

type Tx = Parameters<
  Parameters<
    typeof import("@/lib/db").db.transaction
  >[0]
>[0];

type Verb =
  | "created"
  | "updated"
  | "deleted"
  | "restored"
  | "stage_changed"
  | "completed"
  | "note_added"
  | "assigned";

type ObjectType = "contact" | "company" | "deal" | "task" | "note" | "quote";

export async function logActivity(
  tx: Tx,
  params: {
    workspaceId: string;
    actorId: string;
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
