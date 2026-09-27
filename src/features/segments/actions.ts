"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { segments, sequences } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { countSegmentMembers, selectSegmentMembers } from "./queries";
import {
  idSchema,
  parseRules,
  previewSegmentSchema,
  segmentFormSchema,
  updateSegmentSchema,
} from "./schemas";

export const createSegmentAction = workspaceActionClient
  .inputSchema(segmentFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(segments)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        description: parsedInput.description || null,
        match: parsedInput.match,
        rules: parsedInput.rules,
      })
      .returning({ id: segments.id });

    if (!row) throw new ActionError("Failed to create segment");

    revalidatePath("/marketing/segments");
    return { id: row.id };
  });

export const updateSegmentAction = workspaceActionClient
  .inputSchema(updateSegmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(segments)
      .set({
        name: parsedInput.name,
        description: parsedInput.description || null,
        match: parsedInput.match,
        rules: parsedInput.rules,
      })
      .where(
        and(
          eq(segments.id, parsedInput.id),
          eq(segments.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/marketing/segments");
    return { id: parsedInput.id };
  });

export const deleteSegmentAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    // Campaigns and sequences keep working without their segment (a sent
    // campaign has its recipients frozen anyway), but an auto-enrolling
    // sequence would silently stop — so say no while one still points here.
    const [linked] = await ctx.db
      .select({ id: sequences.id })
      .from(sequences)
      .where(
        and(
          eq(sequences.segmentId, parsedInput.id),
          eq(sequences.workspaceId, ctx.workspaceId),
          eq(sequences.autoEnroll, true),
        ),
      )
      .limit(1);
    if (linked) {
      throw new ActionError(
        "A sequence auto-enrols from this segment. Change that sequence first.",
      );
    }

    await ctx.db
      .delete(segments)
      .where(
        and(
          eq(segments.id, parsedInput.id),
          eq(segments.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/marketing/segments");
    return { id: parsedInput.id };
  });

/** Live count + sample while editing rules, so you see who you're targeting. */
export const previewSegmentAction = workspaceActionClient
  .inputSchema(previewSegmentSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [count, sample] = await Promise.all([
      countSegmentMembers(
        ctx.db,
        ctx.workspaceId,
        parsedInput.match,
        parsedInput.rules,
      ),
      selectSegmentMembers(
        ctx.db,
        ctx.workspaceId,
        parsedInput.match,
        parsedInput.rules,
        5,
      ),
    ]);
    return { count, sample };
  });

/** Used by the campaign editor to show the size of the chosen audience. */
export const segmentSizeAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [segment] = await ctx.db
      .select()
      .from(segments)
      .where(
        and(
          eq(segments.id, parsedInput.id),
          eq(segments.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!segment) throw new ActionError("Segment not found");

    const count = await countSegmentMembers(
      ctx.db,
      ctx.workspaceId,
      segment.match,
      parseRules(segment.rules),
    );
    return { count };
  });
