"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contacts, sequenceEnrollments } from "@/lib/db/schema";
import { workspaceActionClient } from "@/lib/safe-action";

// Opting a contact in or out from inside the CRM — for when someone asks
// you to stop mailing them by phone or in person instead of clicking the
// link in the footer.
export const setMarketingOptOutAction = workspaceActionClient
  .inputSchema(z.object({ contactId: z.uuid(), optOut: z.boolean() }))
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(contacts)
      .set({ marketingOptOutAt: parsedInput.optOut ? new Date() : null })
      .where(
        and(
          eq(contacts.id, parsedInput.contactId),
          eq(contacts.workspaceId, ctx.workspaceId),
        ),
      );

    if (parsedInput.optOut) {
      await ctx.db
        .update(sequenceEnrollments)
        .set({
          status: "stopped",
          stopReason: "unsubscribed",
          nextRunAt: null,
        })
        .where(
          and(
            eq(sequenceEnrollments.contactId, parsedInput.contactId),
            eq(sequenceEnrollments.workspaceId, ctx.workspaceId),
            eq(sequenceEnrollments.status, "active"),
          ),
        );
    }

    revalidatePath(`/contacts/${parsedInput.contactId}`);
    return { optOut: parsedInput.optOut };
  });
