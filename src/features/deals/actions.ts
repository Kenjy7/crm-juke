"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { deals } from "@/lib/db/schema";
import { parseAmountToCents } from "@/lib/format";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  bulkIdsSchema,
  bulkUpdateStageSchema,
  dealFormSchema,
  type DealFormValues,
  idSchema,
  updateDealSchema,
  updateDealStageSchema,
} from "./schemas";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function toRow(input: DealFormValues) {
  const cents = parseAmountToCents(input.value);
  return {
    title: input.title.trim(),
    valueCents: cents ?? 0n,
    currency: input.currency,
    stage: input.stage,
    contactId: orNull(input.contactId),
    companyId: orNull(input.companyId),
    expectedCloseDate: orNull(input.expectedCloseDate),
  };
}

export const createDealAction = workspaceActionClient
  .inputSchema(dealFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(deals)
      .values({ ...toRow(parsedInput), workspaceId: ctx.workspaceId })
      .returning({ id: deals.id });

    if (!row) throw new ActionError("Failed to create deal");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "deal",
      objectId: row.id,
      metadata: { title: parsedInput.title, stage: parsedInput.stage },
    });

    revalidatePath("/deals");
    return { id: row.id };
  });

export const updateDealAction = workspaceActionClient
  .inputSchema(updateDealSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [old] = await ctx.db
      .select({ stage: deals.stage })
      .from(deals)
      .where(
        and(eq(deals.id, id), eq(deals.workspaceId, ctx.workspaceId)),
      )
      .limit(1);

    if (!old) throw new ActionError("Deal not found");

    const [row] = await ctx.db
      .update(deals)
      .set(toRow(rest))
      .where(
        and(
          eq(deals.id, id),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .returning({ id: deals.id });

    if (!row) throw new ActionError("Deal not found");

    if (old.stage !== rest.stage) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "stage_changed",
        objectType: "deal",
        objectId: row.id,
        metadata: { from: old.stage, to: rest.stage, title: rest.title },
      });
    } else {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "updated",
        objectType: "deal",
        objectId: row.id,
        metadata: { title: rest.title },
      });
    }

    revalidatePath("/deals");
    revalidatePath(`/deals/${row.id}`);
    revalidatePath("/deals/kanban");
    return { id: row.id };
  });

export const updateDealStageAction = workspaceActionClient
  .inputSchema(updateDealStageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [old] = await ctx.db
      .select({ stage: deals.stage, title: deals.title })
      .from(deals)
      .where(
        and(
          eq(deals.id, parsedInput.id),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .limit(1);

    if (!old) throw new ActionError("Deal not found");

    if (old.stage === parsedInput.stage) return { id: parsedInput.id };

    await ctx.db
      .update(deals)
      .set({ stage: parsedInput.stage })
      .where(
        and(
          eq(deals.id, parsedInput.id),
          eq(deals.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "stage_changed",
      objectType: "deal",
      objectId: parsedInput.id,
      metadata: {
        from: old.stage,
        to: parsedInput.stage,
        title: old.title,
      },
    });

    revalidatePath("/deals");
    revalidatePath(`/deals/${parsedInput.id}`);
    revalidatePath("/deals/kanban");
    return { id: parsedInput.id };
  });

export const softDeleteDealAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(deals)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(deals.id, parsedInput.id),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .returning({ id: deals.id });

    if (!row) throw new ActionError("Deal not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "deal",
      objectId: row.id,
    });

    revalidatePath("/deals");
    revalidatePath("/deals/kanban");
    return { id: row.id };
  });

export const bulkSoftDeleteDealsAction = workspaceActionClient
  .inputSchema(bulkIdsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const updated = await ctx.db
      .update(deals)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(deals.id, parsedInput.ids),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .returning({ id: deals.id, title: deals.title });

    for (const row of updated) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "deleted",
        objectType: "deal",
        objectId: row.id,
        metadata: { title: row.title, bulk: true },
      });
    }

    revalidatePath("/deals");
    revalidatePath("/deals/kanban");
    return { count: updated.length };
  });

export const bulkUpdateDealStageAction = workspaceActionClient
  .inputSchema(bulkUpdateStageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const before = await ctx.db
      .select({ id: deals.id, title: deals.title, stage: deals.stage })
      .from(deals)
      .where(
        and(
          inArray(deals.id, parsedInput.ids),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      );

    await ctx.db
      .update(deals)
      .set({ stage: parsedInput.stage })
      .where(
        and(
          inArray(deals.id, parsedInput.ids),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      );

    for (const row of before) {
      if (row.stage === parsedInput.stage) continue;
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "stage_changed",
        objectType: "deal",
        objectId: row.id,
        metadata: {
          from: row.stage,
          to: parsedInput.stage,
          title: row.title,
          bulk: true,
        },
      });
    }

    revalidatePath("/deals");
    revalidatePath("/deals/kanban");
    return { count: before.length };
  });
