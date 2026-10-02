import "server-only";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

/**
 * A notification is a nicety: when writing it fails, the classification
 * that triggered it must stand, so the failure only reaches the log.
 */
export async function notify(params: Parameters<typeof createNotification>[1]) {
  try {
    await createNotification(db, params);
  } catch (e) {
    console.error("[outreach] notification failed", { title: params.title, error: e });
  }
}
