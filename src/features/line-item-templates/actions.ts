"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { lineItemTemplates } from "@/lib/db/schema";
import { parseAmountToCents } from "@/lib/format";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  type TemplateFormValues,
  templateFormSchema,
  updateTemplateSchema,
} from "./schemas";

function toRow(input: TemplateFormValues) {
  const cents = parseAmountToCents(input.defaultUnitPrice);
  return {
    name: input.name.trim(),
    description: input.description.trim(),
    defaultQuantity: Number(input.defaultQuantity.replace(",", ".")).toString(),
    defaultUnitPriceCents: cents ?? 0n,
    defaultVatRate: Number(
      input.defaultVatRate.replace(",", "."),
    ).toFixed(2),
  };
}

export const createTemplateAction = workspaceActionClient
  .inputSchema(templateFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(lineItemTemplates)
      .values({ ...toRow(parsedInput), workspaceId: ctx.workspaceId })
      .returning({ id: lineItemTemplates.id });

    if (!row) throw new ActionError("Failed to create template");

    revalidatePath("/settings/templates");
    return { id: row.id };
  });

export const updateTemplateAction = workspaceActionClient
  .inputSchema(updateTemplateSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const [row] = await ctx.db
      .update(lineItemTemplates)
      .set(toRow(rest))
      .where(
        and(
          eq(lineItemTemplates.id, id),
          eq(lineItemTemplates.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: lineItemTemplates.id });

    if (!row) throw new ActionError("Template not found");

    revalidatePath("/settings/templates");
    return { id: row.id };
  });

export const deleteTemplateAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(lineItemTemplates)
      .where(
        and(
          eq(lineItemTemplates.id, parsedInput.id),
          eq(lineItemTemplates.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: lineItemTemplates.id });

    if (!row) throw new ActionError("Template not found");

    revalidatePath("/settings/templates");
    return { id: row.id };
  });
