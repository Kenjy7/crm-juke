"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { onDealStageChanged } from "@/features/outreach/funnel";
import type { db } from "@/lib/db";
import { deals, pipelineStages, workspaceMembers } from "@/lib/db/schema";
import { parseAmountToCents } from "@/lib/format";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { fireTrigger } from "@/features/automations/engine";
import {
  bulkIdsSchema,
  bulkUpdateStageSchema,
  dealFormSchema,
  type DealFormValues,
  type DealStage,
  idSchema,
  updateDealSchema,
  updateDealStageSchema,
} from "./schemas";
import { orNull } from "@/lib/form-helpers";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function toRow(input: DealFormValues) {
  const cents = parseAmountToCents(input.value);
  return {
    title: input.title.trim(),
    valueCents: cents ?? 0n,
    currency: input.currency,
    stage: input.stage,
    contactId: orNull(input.contactId),
    companyId: orNull(input.companyId),
    ownerId: orNull(input.ownerId),
    expectedCloseDate: orNull(input.expectedCloseDate),
    customFields: input.customFields ?? {},
  };
}

// Actions are reachable by direct POST, so the owner id coming off the wire
// is untrusted — it must belong to a member of this workspace, otherwise a
// deal could be parked on a stranger's id and pollute the team report.
async function assertOwnerIsMember(
  db: Tx,
  workspaceId: string,
  ownerId: string | null,
) {
  if (!ownerId) return;
  const [member] = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.userId, ownerId),
      ),
    )
    .limit(1);
  if (!member) throw new ActionError("Owner is not a member of this workspace");
}

export const createDealAction = workspaceActionClient
  .inputSchema(dealFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = toRow(parsedInput);
    await assertOwnerIsMember(ctx.db, ctx.workspaceId, values.ownerId);

    const [row] = await ctx.db
      .insert(deals)
      // An unassigned deal never shows up in the team report, so default
      // ownership to whoever created it.
      .values({
        ...values,
        ownerId: values.ownerId ?? ctx.userId,
        workspaceId: ctx.workspaceId,
      })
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
      .select({ stage: deals.stage, ownerId: deals.ownerId })
      .from(deals)
      .where(and(eq(deals.id, id), eq(deals.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!old) throw new ActionError("Deal not found");

    const values = toRow(rest);
    await assertOwnerIsMember(ctx.db, ctx.workspaceId, values.ownerId);

    const [row] = await ctx.db
      .update(deals)
      .set(values)
      .where(
        and(
          eq(deals.id, id),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .returning({ id: deals.id });

    if (!row) throw new ActionError("Deal not found");

    if (old.ownerId !== values.ownerId) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "assigned",
        objectType: "deal",
        objectId: row.id,
        metadata: {
          title: rest.title,
          from: old.ownerId,
          to: values.ownerId,
        },
      });
    }

    if (old.stage !== rest.stage) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "stage_changed",
        objectType: "deal",
        objectId: row.id,
        metadata: { from: old.stage, to: rest.stage, title: rest.title },
      });
      await onDealStageChanged(ctx.db, {
        workspaceId: ctx.workspaceId,
        dealId: row.id,
        stageName: rest.stage,
        userId: ctx.userId,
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

    const isClosing =
      parsedInput.stage === "won" || parsedInput.stage === "lost";

    const update: Record<string, unknown> = { stage: parsedInput.stage };
    if (isClosing) {
      update.closedAt = new Date();
      update.closeReason = parsedInput.closeReason?.trim() || null;
      update.closeNote = parsedInput.closeNote?.trim() || null;
    } else if (old.stage === "won" || old.stage === "lost") {
      // Re-opening a closed deal — clear close fields.
      update.closedAt = null;
      update.closeReason = null;
      update.closeNote = null;
    }

    await ctx.db
      .update(deals)
      .set(update)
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
        ...(isClosing && parsedInput.closeReason
          ? { closeReason: parsedInput.closeReason }
          : {}),
      },
    });
    await onDealStageChanged(ctx.db, {
      workspaceId: ctx.workspaceId,
      dealId: parsedInput.id,
      stageName: parsedInput.stage,
      userId: ctx.userId,
      dealTitle: old.title,
    });

    // Trigger workflow automations. Failures are swallowed inside the
    // engine so they can't break the user-initiated stage change.
    const triggerCtx = {
      workspaceId: ctx.workspaceId,
      triggeredObjectType: "deal" as const,
      triggeredObjectId: parsedInput.id,
      dealId: parsedInput.id,
      vars: {
        deal_title: old.title,
        from_stage: old.stage,
        to_stage: parsedInput.stage,
      },
    };
    await fireTrigger("deal_stage_changed", triggerCtx, (cfg) => {
      const wantedKind = (cfg as { stageKind?: string }).stageKind ?? "any";
      if (wantedKind === "any") return true;
      if (wantedKind === "won") return parsedInput.stage === "won";
      if (wantedKind === "lost") return parsedInput.stage === "lost";
      return parsedInput.stage !== "won" && parsedInput.stage !== "lost";
    });
    if (parsedInput.stage === "won") await fireTrigger("deal_won", triggerCtx);
    if (parsedInput.stage === "lost")
      await fireTrigger("deal_lost", triggerCtx);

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
      await onDealStageChanged(ctx.db, {
        workspaceId: ctx.workspaceId,
        dealId: row.id,
        stageName: parsedInput.stage,
        userId: ctx.userId,
        dealTitle: row.title,
      });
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

// --- Pipeline-stage drag (kanban) ---------------------------------------

const updateDealStageByIdSchema = z.object({
  id: z.uuid(),
  stageId: z.uuid(),
});

// Maps the pipeline stage's "kind" onto the legacy enum so existing
// queries / automations / analytics keep working. "open" preserves the
// current enum stage when it's already open; otherwise we default to "new".
function legacyStageFromKind(
  kind: "open" | "won" | "lost",
  current: DealStage,
): DealStage {
  if (kind === "won") return "won";
  if (kind === "lost") return "lost";
  if (current === "won" || current === "lost") return "qualified";
  return current;
}

export const updateDealStageByIdAction = workspaceActionClient
  .inputSchema(updateDealStageByIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [old] = await ctx.db
      .select({
        id: deals.id,
        stage: deals.stage,
        stageId: deals.stageId,
        title: deals.title,
      })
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
    if (old.stageId === parsedInput.stageId) return { id: parsedInput.id };

    const [stage] = await ctx.db
      .select({
        id: pipelineStages.id,
        pipelineId: pipelineStages.pipelineId,
        name: pipelineStages.name,
        kind: pipelineStages.kind,
      })
      .from(pipelineStages)
      .where(
        and(
          eq(pipelineStages.id, parsedInput.stageId),
          eq(pipelineStages.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!stage) throw new ActionError("Stage not found");

    const newEnumStage = legacyStageFromKind(stage.kind, old.stage);
    const isClosing = newEnumStage === "won" || newEnumStage === "lost";
    const wasClosed = old.stage === "won" || old.stage === "lost";

    const update: Record<string, unknown> = {
      stage: newEnumStage,
      stageId: stage.id,
      pipelineId: stage.pipelineId,
    };
    if (isClosing && !wasClosed) {
      update.closedAt = new Date();
    } else if (!isClosing && wasClosed) {
      update.closedAt = null;
      update.closeReason = null;
      update.closeNote = null;
    }

    await ctx.db
      .update(deals)
      .set(update)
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
        to: newEnumStage,
        title: old.title,
        stageId: stage.id,
      },
    });
    await onDealStageChanged(ctx.db, {
      workspaceId: ctx.workspaceId,
      dealId: parsedInput.id,
      stageName: stage.name,
      userId: ctx.userId,
      dealTitle: old.title,
    });

    const triggerCtx = {
      workspaceId: ctx.workspaceId,
      triggeredObjectType: "deal" as const,
      triggeredObjectId: parsedInput.id,
      dealId: parsedInput.id,
      vars: {
        deal_title: old.title,
        from_stage: old.stage,
        to_stage: newEnumStage,
      },
    };
    await fireTrigger("deal_stage_changed", triggerCtx, (cfg) => {
      const wantedKind = (cfg as { stageKind?: string }).stageKind ?? "any";
      if (wantedKind === "any") return true;
      if (wantedKind === "won") return newEnumStage === "won";
      if (wantedKind === "lost") return newEnumStage === "lost";
      return newEnumStage !== "won" && newEnumStage !== "lost";
    });
    if (newEnumStage === "won" && old.stage !== "won") {
      await fireTrigger("deal_won", triggerCtx);
    }
    if (newEnumStage === "lost" && old.stage !== "lost") {
      await fireTrigger("deal_lost", triggerCtx);
    }

    revalidatePath("/deals");
    revalidatePath("/deals/kanban");
    revalidatePath(`/deals/${parsedInput.id}`);
    return { id: parsedInput.id };
  });
