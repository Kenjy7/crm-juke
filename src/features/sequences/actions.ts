"use server";

import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  contacts,
  segments,
  sequenceEnrollments,
  sequenceSteps,
  sequences,
} from "@/lib/db/schema";
import type { Tx } from "@/lib/db";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { selectSegmentMembers } from "@/features/segments/queries";
import { parseRules } from "@/features/segments/schemas";
import { runSequences } from "./runner";
import {
  enrollSchema,
  enrollSegmentSchema,
  idSchema,
  moveStepSchema,
  sequenceFormSchema,
  stepFormSchema,
  updateSequenceSchema,
  updateStepSchema,
} from "./schemas";

// A sequence sends from its sender's own mailbox, so only the sender may
// change what goes out or start sending ("sender"). Stopping or removing
// it is also open to owners/admins ("manage"). Legacy sequences without a
// sender can be edited by anyone and are claimed by the editor.
type SequenceCtx = {
  db: Tx;
  userId: string;
  workspaceId: string;
  role: string;
};

async function guardSequence(
  ctx: SequenceCtx,
  sequenceId: string,
  mode: "sender" | "manage",
) {
  const [row] = await ctx.db
    .select({ senderUserId: sequences.senderUserId })
    .from(sequences)
    .where(
      and(eq(sequences.id, sequenceId), eq(sequences.workspaceId, ctx.workspaceId)),
    )
    .limit(1);
  if (!row) throw new ActionError("Sequence not found");

  const isSender = row.senderUserId === null || row.senderUserId === ctx.userId;
  const isAdmin = ctx.role === "owner" || ctx.role === "admin";
  if (isSender || (mode === "manage" && isAdmin)) return;
  throw new ActionError(
    mode === "sender"
      ? "This sequence sends from a colleague's mailbox — only they can change or start it"
      : "Only the sender or an admin can do this",
  );
}

async function sequenceIdForStep(ctx: SequenceCtx, stepId: string) {
  const [row] = await ctx.db
    .select({ sequenceId: sequenceSteps.sequenceId })
    .from(sequenceSteps)
    .where(
      and(
        eq(sequenceSteps.id, stepId),
        eq(sequenceSteps.workspaceId, ctx.workspaceId),
      ),
    )
    .limit(1);
  if (!row) throw new ActionError("Step not found");
  return row.sequenceId;
}

async function sequenceIdForEnrollment(ctx: SequenceCtx, enrollmentId: string) {
  const [row] = await ctx.db
    .select({ sequenceId: sequenceEnrollments.sequenceId })
    .from(sequenceEnrollments)
    .where(
      and(
        eq(sequenceEnrollments.id, enrollmentId),
        eq(sequenceEnrollments.workspaceId, ctx.workspaceId),
      ),
    )
    .limit(1);
  if (!row) throw new ActionError("Enrollment not found");
  return row.sequenceId;
}

function addDays(from: Date, days: number): Date {
  const next = new Date(from);
  next.setDate(next.getDate() + days);
  return next;
}

export const createSequenceAction = workspaceActionClient
  .inputSchema(sequenceFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(sequences)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        description: parsedInput.description || null,
        segmentId: parsedInput.segmentId,
        autoEnroll: parsedInput.autoEnroll && Boolean(parsedInput.segmentId),
        enabled: parsedInput.enabled,
        stopOnReply: parsedInput.stopOnReply,
        stopOnDealWon: parsedInput.stopOnDealWon,
        senderUserId: ctx.userId,
      })
      .returning({ id: sequences.id });

    if (!row) throw new ActionError("Failed to create sequence");

    revalidatePath("/marketing/sequences");
    return { id: row.id };
  });

export const updateSequenceAction = workspaceActionClient
  .inputSchema(updateSequenceSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.id, "sender");
    await ctx.db
      .update(sequences)
      .set({
        name: parsedInput.name,
        description: parsedInput.description || null,
        segmentId: parsedInput.segmentId,
        autoEnroll: parsedInput.autoEnroll && Boolean(parsedInput.segmentId),
        enabled: parsedInput.enabled,
        stopOnReply: parsedInput.stopOnReply,
        stopOnDealWon: parsedInput.stopOnDealWon,
        // Legacy sequences without a sender are claimed by their editor.
        senderUserId: sql`coalesce(${sequences.senderUserId}, ${ctx.userId}::uuid)`,
      })
      .where(
        and(
          eq(sequences.id, parsedInput.id),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`/marketing/sequences/${parsedInput.id}`);
    revalidatePath("/marketing/sequences");
    return { id: parsedInput.id };
  });

export const toggleSequenceAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [current] = await ctx.db
      .select({ enabled: sequences.enabled })
      .from(sequences)
      .where(
        and(
          eq(sequences.id, parsedInput.id),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!current) throw new ActionError("Sequence not found");
    // Turning a sequence on starts sending as its sender; off is a stop.
    await guardSequence(ctx, parsedInput.id, current.enabled ? "manage" : "sender");

    await ctx.db
      .update(sequences)
      .set({ enabled: !current.enabled })
      .where(eq(sequences.id, parsedInput.id));

    revalidatePath("/marketing/sequences");
    revalidatePath(`/marketing/sequences/${parsedInput.id}`);
    return { enabled: !current.enabled };
  });

export const deleteSequenceAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.id, "manage");
    await ctx.db
      .delete(sequences)
      .where(
        and(
          eq(sequences.id, parsedInput.id),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/marketing/sequences");
    return { id: parsedInput.id };
  });

export const addStepAction = workspaceActionClient
  .inputSchema(stepFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.sequenceId, "sender");
    const [sequence] = await ctx.db
      .select({ id: sequences.id })
      .from(sequences)
      .where(
        and(
          eq(sequences.id, parsedInput.sequenceId),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!sequence) throw new ActionError("Sequence not found");

    const [last] = await ctx.db
      .select({ position: sequenceSteps.position })
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, parsedInput.sequenceId))
      .orderBy(sql`position desc`)
      .limit(1);

    await ctx.db.insert(sequenceSteps).values({
      workspaceId: ctx.workspaceId,
      sequenceId: parsedInput.sequenceId,
      position: (last?.position ?? -1) + 1,
      waitDays: parsedInput.waitDays,
      subject: parsedInput.subject,
      body: parsedInput.body,
    });

    revalidatePath(`/marketing/sequences/${parsedInput.sequenceId}`);
    return { ok: true };
  });

export const updateStepAction = workspaceActionClient
  .inputSchema(updateStepSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, await sequenceIdForStep(ctx, parsedInput.id), "sender");
    await ctx.db
      .update(sequenceSteps)
      .set({
        subject: parsedInput.subject,
        body: parsedInput.body,
        waitDays: parsedInput.waitDays,
      })
      .where(
        and(
          eq(sequenceSteps.id, parsedInput.id),
          eq(sequenceSteps.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`/marketing/sequences/${parsedInput.sequenceId}`);
    return { id: parsedInput.id };
  });

export const deleteStepAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, await sequenceIdForStep(ctx, parsedInput.id), "sender");
    const [step] = await ctx.db
      .select({ sequenceId: sequenceSteps.sequenceId })
      .from(sequenceSteps)
      .where(
        and(
          eq(sequenceSteps.id, parsedInput.id),
          eq(sequenceSteps.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!step) throw new ActionError("Step not found");

    await ctx.db
      .delete(sequenceSteps)
      .where(eq(sequenceSteps.id, parsedInput.id));

    // Close the gap so positions stay 0..n-1 — enrollments index into them.
    const rest = await ctx.db
      .select({ id: sequenceSteps.id })
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, step.sequenceId))
      .orderBy(asc(sequenceSteps.position));

    for (const [index, row] of rest.entries()) {
      await ctx.db
        .update(sequenceSteps)
        .set({ position: index })
        .where(eq(sequenceSteps.id, row.id));
    }

    revalidatePath(`/marketing/sequences/${step.sequenceId}`);
    return { id: parsedInput.id };
  });

export const moveStepAction = workspaceActionClient
  .inputSchema(moveStepSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, await sequenceIdForStep(ctx, parsedInput.id), "sender");
    const [step] = await ctx.db
      .select()
      .from(sequenceSteps)
      .where(
        and(
          eq(sequenceSteps.id, parsedInput.id),
          eq(sequenceSteps.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!step) throw new ActionError("Step not found");

    const siblings = await ctx.db
      .select()
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, step.sequenceId))
      .orderBy(asc(sequenceSteps.position));

    const index = siblings.findIndex((s) => s.id === step.id);
    const target = parsedInput.direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= siblings.length) return { ok: true };

    const other = siblings[target];
    if (!other) return { ok: true };

    await ctx.db
      .update(sequenceSteps)
      .set({ position: other.position })
      .where(eq(sequenceSteps.id, step.id));
    await ctx.db
      .update(sequenceSteps)
      .set({ position: step.position })
      .where(eq(sequenceSteps.id, other.id));

    revalidatePath(`/marketing/sequences/${step.sequenceId}`);
    return { ok: true };
  });

/** Adds specific contacts by hand. */
export const enrollContactsAction = workspaceActionClient
  .inputSchema(enrollSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.sequenceId, "sender");
    const [first] = await ctx.db
      .select({ waitDays: sequenceSteps.waitDays })
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, parsedInput.sequenceId))
      .orderBy(asc(sequenceSteps.position))
      .limit(1);
    if (!first) throw new ActionError("Add a step before enrolling anyone.");

    const eligible = await ctx.db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(
          eq(contacts.workspaceId, ctx.workspaceId),
          inArray(contacts.id, parsedInput.contactIds),
          sql`${contacts.email} is not null`,
          sql`${contacts.marketingOptOutAt} is null`,
          sql`${contacts.deletedAt} is null`,
        ),
      );
    if (eligible.length === 0) {
      throw new ActionError("None of these contacts can be mailed.");
    }

    const inserted = await ctx.db
      .insert(sequenceEnrollments)
      .values(
        eligible.map((c) => ({
          workspaceId: ctx.workspaceId,
          sequenceId: parsedInput.sequenceId,
          contactId: c.id,
          nextRunAt: addDays(new Date(), first.waitDays),
        })),
      )
      .onConflictDoNothing()
      .returning({ id: sequenceEnrollments.id });

    if (inserted.length > 0) {
      await ctx.db
        .update(sequences)
        .set({
          enrolledCount: sql`${sequences.enrolledCount} + ${inserted.length}`,
        })
        .where(eq(sequences.id, parsedInput.sequenceId));
    }

    revalidatePath(`/marketing/sequences/${parsedInput.sequenceId}`);
    return { enrolled: inserted.length };
  });

/** Enrols everyone currently in the sequence's segment, in one go. */
export const enrollSegmentAction = workspaceActionClient
  .inputSchema(enrollSegmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.sequenceId, "sender");
    const [sequence] = await ctx.db
      .select()
      .from(sequences)
      .where(
        and(
          eq(sequences.id, parsedInput.sequenceId),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!sequence) throw new ActionError("Sequence not found");
    if (!sequence.segmentId) {
      throw new ActionError("This sequence has no segment.");
    }

    const [segment] = await ctx.db
      .select()
      .from(segments)
      .where(eq(segments.id, sequence.segmentId))
      .limit(1);
    if (!segment) throw new ActionError("The segment no longer exists.");

    const [first] = await ctx.db
      .select({ waitDays: sequenceSteps.waitDays })
      .from(sequenceSteps)
      .where(eq(sequenceSteps.sequenceId, sequence.id))
      .orderBy(asc(sequenceSteps.position))
      .limit(1);
    if (!first) throw new ActionError("Add a step before enrolling anyone.");

    const members = await selectSegmentMembers(
      ctx.db,
      ctx.workspaceId,
      segment.match,
      parseRules(segment.rules),
    );
    if (members.length === 0) throw new ActionError("The segment is empty.");

    const inserted = await ctx.db
      .insert(sequenceEnrollments)
      .values(
        members.map((m) => ({
          workspaceId: ctx.workspaceId,
          sequenceId: sequence.id,
          contactId: m.id,
          nextRunAt: addDays(new Date(), first.waitDays),
        })),
      )
      .onConflictDoNothing()
      .returning({ id: sequenceEnrollments.id });

    if (inserted.length > 0) {
      await ctx.db
        .update(sequences)
        .set({
          enrolledCount: sql`${sequences.enrolledCount} + ${inserted.length}`,
        })
        .where(eq(sequences.id, sequence.id));
    }

    revalidatePath(`/marketing/sequences/${sequence.id}`);
    return { enrolled: inserted.length };
  });

export const stopEnrollmentAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(
      ctx,
      await sequenceIdForEnrollment(ctx, parsedInput.id),
      "manage",
    );
    const [row] = await ctx.db
      .update(sequenceEnrollments)
      .set({ status: "stopped", stopReason: "manual", nextRunAt: null })
      .where(
        and(
          eq(sequenceEnrollments.id, parsedInput.id),
          eq(sequenceEnrollments.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ sequenceId: sequenceEnrollments.sequenceId });

    if (row) revalidatePath(`/marketing/sequences/${row.sequenceId}`);
    return { id: parsedInput.id };
  });

/** Runs this sequence's due work now instead of waiting for the cron. */
export const runSequenceNowAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await guardSequence(ctx, parsedInput.id, "sender");
    const [sequence] = await ctx.db
      .select({ id: sequences.id })
      .from(sequences)
      .where(
        and(
          eq(sequences.id, parsedInput.id),
          eq(sequences.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!sequence) throw new ActionError("Sequence not found");

    const result = await runSequences({ sequenceId: sequence.id });

    revalidatePath(`/marketing/sequences/${sequence.id}`);
    return result;
  });
