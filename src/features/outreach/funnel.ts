import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { logActivity } from "@/lib/activity";
import type { Db, Tx } from "@/lib/db";
import { contacts, deals, outreach, outreachTasks, pipelines, pipelineStages } from "@/lib/db/schema";
import { isQuoteStage, quoteFollowUpDueDate } from "./task-rules";

// The sales funnel after a positive answer (phase 6). It lives in the
// existing deals pipeline: a lead that shows interest gets a deal in the
// "Outreach" pipeline, and the kanban, value and close reason come along
// for free.

export const FUNNEL_PIPELINE = "Outreach";

const FUNNEL_STAGES = [
  { name: "In gesprek", kind: "open", color: "sky", probability: 20 },
  { name: "Gesprek gepland", kind: "open", color: "violet", probability: 40 },
  { name: "Offerte verstuurd", kind: "open", color: "amber", probability: 60 },
  { name: "Gewonnen", kind: "won", color: "emerald", probability: 100 },
  { name: "Verloren", kind: "lost", color: "zinc", probability: 0 },
] as const;

/** The Outreach pipeline with its stages, created the first time. */
export async function ensureFunnelPipeline(d: Db | Tx, workspaceId: string) {
  let [pipeline] = await d
    .select({ id: pipelines.id })
    .from(pipelines)
    .where(and(eq(pipelines.workspaceId, workspaceId), eq(pipelines.name, FUNNEL_PIPELINE)))
    .limit(1);
  if (!pipeline) {
    [pipeline] = await d
      .insert(pipelines)
      .values({ workspaceId, name: FUNNEL_PIPELINE, position: 99 })
      .onConflictDoNothing()
      .returning({ id: pipelines.id });
    if (!pipeline) {
      // Another request created it between our select and insert.
      [pipeline] = await d
        .select({ id: pipelines.id })
        .from(pipelines)
        .where(and(eq(pipelines.workspaceId, workspaceId), eq(pipelines.name, FUNNEL_PIPELINE)))
        .limit(1);
    }
    if (!pipeline) throw new Error("Could not create the Outreach pipeline");
    await d.insert(pipelineStages).values(
      FUNNEL_STAGES.map((s, i) => ({
        pipelineId: pipeline!.id,
        workspaceId,
        name: s.name,
        kind: s.kind,
        color: s.color,
        probability: s.probability,
        position: i,
      })),
    );
  }
  const stages = await d
    .select({ id: pipelineStages.id, name: pipelineStages.name, kind: pipelineStages.kind })
    .from(pipelineStages)
    .where(eq(pipelineStages.pipelineId, pipeline.id))
    .orderBy(asc(pipelineStages.position));
  return { id: pipeline.id, stages };
}

/**
 * The lead showed interest: make sure it has an open deal in the funnel.
 * An open deal the lead already has (in any pipeline) is left alone.
 */
export async function ensureFunnelDeal(
  d: Db | Tx,
  o: { workspaceId: string; contactId: string; title: string; userId: string | null },
) {
  const [existing] = await d
    .select({ id: deals.id })
    .from(deals)
    .where(
      and(
        eq(deals.workspaceId, o.workspaceId),
        eq(deals.contactId, o.contactId),
        isNull(deals.deletedAt),
        inArray(deals.stage, ["new", "qualified", "proposal"]),
      ),
    )
    .limit(1);
  if (existing) return existing.id;

  const funnel = await ensureFunnelPipeline(d, o.workspaceId);
  const first = funnel.stages.find((s) => s.kind === "open") ?? funnel.stages[0];
  const [lead] = await d
    .select({ companyId: contacts.companyId })
    .from(contacts)
    .where(eq(contacts.id, o.contactId))
    .limit(1);
  const [deal] = await d
    .insert(deals)
    .values({
      workspaceId: o.workspaceId,
      title: o.title,
      stage: "qualified",
      pipelineId: funnel.id,
      stageId: first?.id ?? null,
      contactId: o.contactId,
      companyId: lead?.companyId ?? null,
      ownerId: o.userId,
    })
    .returning({ id: deals.id });
  if (!deal) return null;
  await logActivity(d, {
    workspaceId: o.workspaceId,
    actorId: o.userId,
    verb: "created",
    objectType: "deal",
    objectId: deal.id,
    metadata: { title: o.title, outreach: "interest" },
  });
  console.info("[outreach] funnel deal created", { dealId: deal.id, contactId: o.contactId });
  return deal.id;
}

/** Moves the lead's open funnel deal to the named stage, if both exist. */
export async function moveFunnelDeal(
  d: Db | Tx,
  o: { workspaceId: string; contactId: string; stageName: string; userId: string | null },
) {
  const funnel = await ensureFunnelPipeline(d, o.workspaceId);
  const stage = funnel.stages.find((s) => s.name.toLowerCase() === o.stageName.toLowerCase());
  if (!stage) return null;
  const [deal] = await d
    .select({ id: deals.id, stageId: deals.stageId, title: deals.title })
    .from(deals)
    .where(
      and(
        eq(deals.workspaceId, o.workspaceId),
        eq(deals.contactId, o.contactId),
        isNull(deals.deletedAt),
        inArray(deals.stage, ["new", "qualified", "proposal"]),
      ),
    )
    .limit(1);
  if (!deal || deal.stageId === stage.id) return deal?.id ?? null;
  await d
    .update(deals)
    .set({ stageId: stage.id, pipelineId: funnel.id })
    .where(eq(deals.id, deal.id));
  await logActivity(d, {
    workspaceId: o.workspaceId,
    actorId: o.userId,
    verb: "stage_changed",
    objectType: "deal",
    objectId: deal.id,
    metadata: { to: stage.name, title: deal.title, via: "outreach" },
  });
  await onDealStageChanged(d, {
    workspaceId: o.workspaceId,
    dealId: deal.id,
    stageName: stage.name,
    userId: o.userId,
    contactId: o.contactId,
    dealTitle: deal.title,
  });
  return deal.id;
}

/**
 * Runs on every deal stage change, wherever it came from (kanban drag,
 * edit dialog, booking webhook): the change lands on the lead's own
 * timeline, and a quote that went out gets a follow-up task 5 workdays on.
 */
export async function onDealStageChanged(
  d: Db | Tx,
  o: {
    workspaceId: string;
    dealId: string;
    stageName: string;
    userId: string | null;
    contactId?: string | null;
    dealTitle?: string;
  },
) {
  let { contactId, dealTitle } = o;
  if (contactId === undefined || dealTitle === undefined) {
    const [row] = await d
      .select({ contactId: deals.contactId, title: deals.title })
      .from(deals)
      .where(and(eq(deals.id, o.dealId), eq(deals.workspaceId, o.workspaceId)))
      .limit(1);
    contactId = row?.contactId ?? null;
    dealTitle = row?.title ?? "";
  }
  if (!contactId) return;
  await logActivity(d, {
    workspaceId: o.workspaceId,
    actorId: o.userId,
    verb: "updated",
    objectType: "contact",
    objectId: contactId,
    metadata: { deal_stage: o.stageName, deal_title: dealTitle, deal_id: o.dealId },
  });

  if (!isQuoteStage(o.stageName)) return;
  // One open follow-up per quote is enough, however often the card moves.
  const [open] = await d
    .select({ id: outreachTasks.id })
    .from(outreachTasks)
    .where(
      and(
        eq(outreachTasks.workspaceId, o.workspaceId),
        eq(outreachTasks.contactId, contactId),
        eq(outreachTasks.type, "recontact"),
        eq(outreachTasks.status, "open"),
      ),
    )
    .limit(1);
  if (open) return;
  const [row] = await d
    .select({ id: outreach.id })
    .from(outreach)
    .where(and(eq(outreach.workspaceId, o.workspaceId), eq(outreach.contactId, contactId)))
    .limit(1);
  await d.insert(outreachTasks).values({
    workspaceId: o.workspaceId,
    contactId,
    outreachId: row?.id ?? null,
    type: "recontact",
    dueDate: quoteFollowUpDueDate(new Date()),
    note: `Offerte opvolgen · ${dealTitle}`,
    assigneeId: o.userId,
  });
  console.info("[outreach] quote follow-up task", { dealId: o.dealId, contactId });
}
