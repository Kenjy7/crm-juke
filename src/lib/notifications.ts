import "server-only";
import { notifications } from "@/lib/db/schema";

type Tx =
  | Parameters<Parameters<typeof import("@/lib/db").db.transaction>[0]>[0]
  | (typeof import("@/lib/db"))["db"];

type NotificationType =
  | "task_assigned"
  | "task_due_soon"
  | "quote_accepted"
  | "quote_rejected"
  | "invoice_paid"
  | "invoice_overdue"
  | "ticket_assigned"
  | "ticket_reply"
  | "outreach_reply";

export async function createNotification(
  tx: Tx,
  params: {
    workspaceId: string;
    userId: string;
    type: NotificationType;
    title: string;
    body?: string | null;
    link?: string | null;
  },
) {
  await tx.insert(notifications).values({
    workspaceId: params.workspaceId,
    userId: params.userId,
    type: params.type,
    title: params.title,
    body: params.body ?? null,
    link: params.link ?? null,
  });
}
