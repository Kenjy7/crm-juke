"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { leadForms } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  leadFormSchema,
  updateLeadFormSchema,
} from "./schemas";

export const createLeadFormAction = workspaceActionClient
  .inputSchema(leadFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(leadForms)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        slug: parsedInput.slug,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        successMessage: parsedInput.successMessage,
        redirectUrl:
          parsedInput.redirectUrl.trim() === ""
            ? null
            : parsedInput.redirectUrl.trim(),
        fields: parsedInput.fields,
        createDeal: parsedInput.createDeal,
        enabled: parsedInput.enabled,
      })
      .returning({ id: leadForms.id })
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("lead_forms_slug_unique")) {
          throw new ActionError("Slug is already taken");
        }
        throw e;
      });

    if (!row) throw new ActionError("Failed to create form");

    revalidatePath("/settings/forms");
    return { id: row.id };
  });

export const updateLeadFormAction = workspaceActionClient
  .inputSchema(updateLeadFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(leadForms)
      .set({
        name: parsedInput.name,
        slug: parsedInput.slug,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        successMessage: parsedInput.successMessage,
        redirectUrl:
          parsedInput.redirectUrl.trim() === ""
            ? null
            : parsedInput.redirectUrl.trim(),
        fields: parsedInput.fields,
        createDeal: parsedInput.createDeal,
        enabled: parsedInput.enabled,
      })
      .where(
        and(
          eq(leadForms.id, parsedInput.id),
          eq(leadForms.workspaceId, ctx.workspaceId),
        ),
      )
      .catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes("lead_forms_slug_unique")) {
          throw new ActionError("Slug is already taken");
        }
        throw e;
      });

    revalidatePath("/settings/forms");
    revalidatePath(`/settings/forms/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const deleteLeadFormAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(leadForms)
      .where(
        and(
          eq(leadForms.id, parsedInput.id),
          eq(leadForms.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/forms");
    return { id: parsedInput.id };
  });
