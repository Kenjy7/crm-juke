"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { actionClient } from "@/lib/safe-action";
import { applyUnsubscribe, resubscribe } from "./unsubscribe";

// Public, unauthenticated actions: the link in the mail is the credential.
// They're deliberately not on workspaceActionClient — the person clicking
// unsubscribe is a customer, not a CRM user.

const tokenSchema = z.object({
  token: z.string().min(10).max(120),
  recipientId: z.uuid().nullable(),
});

export const unsubscribeAction = actionClient
  .inputSchema(tokenSchema)
  .action(async ({ parsedInput }) => {
    const ok = await applyUnsubscribe(parsedInput.token, parsedInput.recipientId);
    revalidatePath(`/u/${parsedInput.token}`);
    return { ok };
  });

export const resubscribeAction = actionClient
  .inputSchema(z.object({ token: z.string().min(10).max(120) }))
  .action(async ({ parsedInput }) => {
    const ok = await resubscribe(parsedInput.token);
    revalidatePath(`/u/${parsedInput.token}`);
    return { ok };
  });
