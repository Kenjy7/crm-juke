"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { completeJson } from "@/lib/ai/openai";
import {
  companies,
  contacts,
  emailMessages,
  outreach,
  outreachExclusions,
  outreachMessages,
  outreachSettings,
  outreachTasks,
  prospects,
} from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { canSendEmail } from "@/features/mail-accounts/send";
import { createLeadFromProspect } from "@/features/prospects/convert";
import { AnalysisFormatError, analyzeOutreach } from "./analyze";
import { enrichProspect, firstNameFromEmail, suggestRecipient } from "./enrich";
import {
  composeFollowUp,
  findReply,
  FollowUpFormatError,
  markReplied,
  MAX_FOLLOW_UPS,
  nextFollowUpAfter,
} from "./follow-up";
import { draftSystem, draftUser, tidy, withFooter } from "./prompts";
import { decideFor } from "./queue";
import { ensureFunnelDeal } from "./funnel";
import { needsOutcome, outcomeEffect } from "./task-rules";
import { SEND_CHECK_LABELS } from "./send-rules";
import {
  dailyLimitSchema,
  draftOptionsSchema,
  draftSchema,
  assignUnmatchedSchema,
  bookingUrlSchema,
  completeTaskSchema,
  exclusionIdSchema,
  exclusionSchema,
  prospectIdSchema,
  skipTaskSchema,
  regionsSchema,
  saveDraftSchema,
  sendSchema,
  type Analysis,
} from "./schemas";

type Ctx = {
  db: Parameters<Parameters<typeof workspaceActionClient.action>[0]>[0]["ctx"]["db"];
  workspaceId: string;
  userId: string;
};

async function loadProspect(ctx: Ctx, prospectId: string) {
  const [p] = await ctx.db
    .select()
    .from(prospects)
    .where(and(eq(prospects.id, prospectId), eq(prospects.workspaceId, ctx.workspaceId)))
    .limit(1);
  if (!p) throw new ActionError("Prospect not found");
  return p;
}

async function loadOutreach(ctx: Ctx, prospectId: string) {
  const [o] = await ctx.db
    .select()
    .from(outreach)
    .where(and(eq(outreach.prospectId, prospectId), eq(outreach.workspaceId, ctx.workspaceId)))
    .limit(1);
  return o ?? null;
}

function revalidate(prospectId: string) {
  revalidatePath("/leads/outreach");
  revalidatePath(`/leads/outreach/${prospectId}`);
}

async function aiBudget(ctx: Ctx) {
  const limit = await checkRateLimit({
    key: `ai:outreach:${ctx.userId}`,
    limit: 60,
    windowMinutes: 60,
  });
  if (!limit.ok) throw new ActionError("Too many AI requests. Try again in a few minutes.");
}

function parseJson<T>(raw: string, schema: z.ZodType<T>): T {
  try {
    return schema.parse(JSON.parse(raw));
  } catch {
    throw new ActionError("The AI answered in an unexpected format. Try again.");
  }
}

/** Step 1: fetch website, KBO and Google data and detect signals. */
export const researchProspectAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const existing = await loadOutreach(ctx, p.id);
    const enrichment = await enrichProspect(p);
    const recipient = existing?.recipientEmail ?? suggestRecipient(p, enrichment);
    const contactName = existing?.contactName ?? firstNameFromEmail(recipient);

    if (existing) {
      await ctx.db
        .update(outreach)
        .set({
          enrichment,
          enrichedAt: new Date(),
          recipientEmail: recipient,
          contactName,
        })
        .where(eq(outreach.id, existing.id));
    } else {
      await ctx.db.insert(outreach).values({
        workspaceId: ctx.workspaceId,
        prospectId: p.id,
        contactId: p.contactId,
        status: "enriched",
        enrichment,
        enrichedAt: new Date(),
        recipientEmail: recipient,
        contactName,
      });
    }
    // What research found goes onto the company and lead too, but only
    // into empty fields: never over something you typed yourself.
    const site = enrichment.website?.ok ? enrichment.website.url : null;
    const phone = p.phone ?? enrichment.kbo?.phone ?? enrichment.website?.phones[0] ?? null;
    const industry = enrichment.kbo?.nace[0]?.description ?? null;
    const founded = enrichment.kbo?.startDate ? Number(enrichment.kbo.startDate.slice(0, 4)) : null;
    await ctx.db
      .update(prospects)
      .set({
        website: sql`coalesce(${prospects.website}, ${site})`,
        email: sql`coalesce(${prospects.email}, ${recipient})`,
        phone: sql`coalesce(${prospects.phone}, ${phone})`,
      })
      .where(eq(prospects.id, p.id));
    if (p.companyId) {
      await ctx.db
        .update(companies)
        .set({
          website: sql`coalesce(${companies.website}, ${site})`,
          email: sql`coalesce(${companies.email}, ${recipient})`,
          phone: sql`coalesce(${companies.phone}, ${phone})`,
          industry: sql`coalesce(${companies.industry}, ${industry})`,
          foundedYear: sql`coalesce(${companies.foundedYear}, ${founded}::int)`,
          linkedinUrl: sql`coalesce(${companies.linkedinUrl}, ${enrichment.website?.socials.linkedin ?? null})`,
          enrichedAt: new Date(),
        })
        .where(eq(companies.id, p.companyId));
      revalidatePath(`/companies/${p.companyId}`);
    }
    if (p.contactId) {
      await ctx.db
        .update(contacts)
        .set({
          email: sql`coalesce(${contacts.email}, ${recipient})`,
          phone: sql`coalesce(${contacts.phone}, ${phone})`,
        })
        .where(eq(contacts.id, p.contactId));
      revalidatePath(`/contacts/${p.contactId}`);
    }

    revalidate(p.id);
    return { ok: true };
  });

/** Step 2: the AI picks the strongest pain points and scores the fit. */
export const analyzeProspectAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const o = await loadOutreach(ctx, p.id);
    if (!o?.enrichment) throw new ActionError("Research the prospect first.");
    await aiBudget(ctx);

    const { analysis, fit } = await analyzeOutreach(ctx.db, p, o).catch((e: unknown) => {
      if (e instanceof AnalysisFormatError) throw new ActionError(e.message);
      throw e;
    });
    revalidate(p.id);
    return { score: analysis.score, fit };
  });

/** Step 3: a first mail to build on. Also used to rewrite it. */
export const writeDraftAction = workspaceActionClient
  .inputSchema(draftOptionsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const o = await loadOutreach(ctx, p.id);
    if (!o?.analysis) throw new ActionError("Analyse the prospect first.");
    if (o.firstSentAt) throw new ActionError("The first mail was already sent.");
    await aiBudget(ctx);

    const analysis = o.analysis as Analysis;
    const salutation = parsedInput.salutation ?? o.salutation;
    const contactName =
      parsedInput.contactName === undefined ? o.contactName : parsedInput.contactName || null;
    const raw = await completeJson({
      system: draftSystem(salutation),
      user: draftUser({
        companyName: p.name,
        analysis,
        sector: analysis.sector,
        contactName,
      }),
      maxTokens: 800,
      temperature: 0.3,
    });
    const draft = parseJson(raw, draftSchema);

    await ctx.db
      .update(outreach)
      .set({
        status: "draft_ready",
        step: 0,
        contactName,
        salutation,
        subject: tidy(draft.subject).replace(/\.$/, ""),
        body: withFooter(tidy(draft.body)),
      })
      .where(eq(outreach.id, o.id));
    revalidate(p.id);
    return { ok: true };
  });

/** A follow-up on the first mail, when it is due. */
export const writeFollowUpAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const o = await loadOutreach(ctx, p.id);
    if (!o?.firstSentAt || !o.firstBody) throw new ActionError("No first mail was sent yet.");
    if (o.step > MAX_FOLLOW_UPS) throw new ActionError("Both follow-ups were already sent.");
    if (o.status === "replied" || o.status === "opted_out") {
      throw new ActionError("They already answered, so no follow-up.");
    }
    const reply = await findReply(ctx.db, o);
    if (reply) {
      await markReplied(ctx.db, o, reply);
      revalidate(p.id);
      throw new ActionError("They replied in the meantime. Follow-ups are stopped.");
    }
    await aiBudget(ctx);

    const draft = await composeFollowUp(o).catch((e: unknown) => {
      if (e instanceof FollowUpFormatError) throw new ActionError(e.message);
      throw e;
    });

    await ctx.db
      .update(outreach)
      .set({ status: "draft_ready", subject: draft.subject, body: draft.body })
      .where(eq(outreach.id, o.id));
    revalidate(p.id);
    return { ok: true };
  });

export const saveDraftAction = workspaceActionClient
  .inputSchema(saveDraftSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o) throw new ActionError("Research the prospect first.");
    await ctx.db
      .update(outreach)
      .set({
        contactName: parsedInput.contactName || null,
        recipientEmail: parsedInput.recipientEmail?.toLowerCase() || null,
        salutation: parsedInput.salutation,
        subject: parsedInput.subject,
        body: parsedInput.body,
      })
      .where(eq(outreach.id, o.id));
    revalidate(parsedInput.prospectId);
    return { ok: true };
  });

/**
 * Approves the draft: it goes into the send queue and the send job mails it
 * from your own mailbox inside the send window, after the six checks. The
 * first approval turns the prospect into a lead (if it wasn't one yet) so
 * replies land on it.
 */
export const approveOutreachAction = workspaceActionClient
  .inputSchema(sendSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const o = await loadOutreach(ctx, p.id);
    if (!o || o.status !== "draft_ready") throw new ActionError("There is no draft to approve.");
    const to = parsedInput.recipientEmail.toLowerCase();
    // After an answer the draft is a reply to that person, not a next cold
    // mail: it skips the sequence bookkeeping and the cold-mail checks.
    const isReply = o.sequenceStatus === "answered";

    const sender = { userId: ctx.userId, workspaceId: ctx.workspaceId };
    if (!(await canSendEmail(sender))) {
      throw new ActionError("Email is not set up. Connect your mailbox in Settings → Email.");
    }

    // The lead the mail belongs to.
    let contactId = o.contactId ?? p.contactId;
    if (!contactId) {
      const created = await createLeadFromProspect(ctx.db, p, ctx.userId);
      if (!created) throw new ActionError("Could not create the lead.");
      contactId = created.contactId;
    }
    const [lead] = await ctx.db
      .select({ email: contacts.email })
      .from(contacts)
      .where(and(eq(contacts.id, contactId), isNull(contacts.deletedAt)))
      .limit(1);
    if (lead && !lead.email) {
      await ctx.db.update(contacts).set({ email: to }).where(eq(contacts.id, contactId));
    }

    // Consent goes with the address: it no longer counts once the address
    // changes. Stored before the checks, which read it.
    if (parsedInput.personalConsent) {
      await ctx.db
        .update(outreach)
        .set({ consentEmail: to, consentAt: new Date() })
        .where(eq(outreach.id, o.id));
    }

    // Run the checks now too, so a mail that can never go out is refused
    // here instead of failing in the queue later. The daily limit only
    // delays, so it doesn't stop the approval.
    const decision = await decideFor(
      ctx.db,
      {
        id: o.id,
        workspaceId: ctx.workspaceId,
        contactId,
        recipientEmail: to,
        sequenceStatus: "active",
        firstSentAt: o.firstSentAt,
      },
      new Date(),
      isReply ? "reply" : "sequence",
    );
    if (decision.action === "block") {
      if (decision.check === "replied") {
        const reply = await findReply(ctx.db, o);
        if (reply) await markReplied(ctx.db, o, reply);
        revalidate(p.id);
      }
      throw new ActionError(`Not queued: ${SEND_CHECK_LABELS[decision.check]}`);
    }

    await ctx.db.insert(outreachMessages).values({
      workspaceId: ctx.workspaceId,
      contactId,
      outreachId: o.id,
      direction: "out",
      channel: "email",
      status: "approved",
      subject: parsedInput.subject,
      body: parsedInput.body,
      // Null marks a reply: outside the sequence and the daily limit.
      step: isReply ? null : o.step + 1,
      userId: ctx.userId,
    });
    await ctx.db
      .update(outreach)
      .set({
        status: "queued",
        sequenceStatus: isReply ? o.sequenceStatus : "active",
        contactId,
        recipientEmail: to,
        contactName: parsedInput.contactName || null,
        salutation: parsedInput.salutation,
        // Kept on the row so "back to draft" can restore it.
        subject: parsedInput.subject,
        body: parsedInput.body,
      })
      .where(eq(outreach.id, o.id));
    console.info("[outreach] approved", { outreachId: o.id, to, step: o.step + 1 });

    revalidate(p.id);
    revalidatePath(`/contacts/${contactId}`);
    revalidatePath("/leads");
    return { contactId };
  });

/** Drops approved, unsent mails of this outreach from the queue. */
async function dequeue(ctx: Ctx, outreachId: string) {
  await ctx.db
    .delete(outreachMessages)
    .where(and(eq(outreachMessages.outreachId, outreachId), eq(outreachMessages.status, "approved")));
}

/** Takes an approved mail out of the queue, back to an editable draft. */
export const unqueueOutreachAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o || o.status !== "queued") throw new ActionError("Nothing is waiting in the queue.");
    await dequeue(ctx, o.id);
    await ctx.db
      .update(outreach)
      // The sequence state is untouched by queueing, so it stays what it
      // was: active, answered (a reply draft), or not started yet.
      .set({ status: "draft_ready", sequenceStatus: o.firstSentAt ? o.sequenceStatus : "not_started" })
      .where(and(eq(outreach.id, o.id), eq(outreach.status, "queued")));
    revalidate(parsedInput.prospectId);
    return { ok: true };
  });

const outcomeSchema = prospectIdSchema.extend({
  outcome: z.enum(["replied", "not_interested", "resume", "opted_out", "skipped", "reopen"]),
});

/**
 * Manual outcomes: they answered (or answered elsewhere), said no, asked to
 * stop, or the "reply" was an out-of-office so the sequence resumes. Until
 * the AI sorts replies (phase 4), a reply pauses the sequence and you pick
 * one of these.
 */
export const setOutreachOutcomeAction = workspaceActionClient
  .inputSchema(outcomeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o) throw new ActionError("Research the prospect first.");
    const now = new Date();
    if (parsedInput.outcome !== "reopen" && parsedInput.outcome !== "resume") await dequeue(ctx, o.id);

    switch (parsedInput.outcome) {
      case "replied":
        await ctx.db
          .update(outreach)
          .set({
            status: "replied",
            sequenceStatus: "answered",
            repliedAt: now,
            nextActionAt: null,
            nextActionType: null,
          })
          .where(eq(outreach.id, o.id));
        break;
      case "not_interested":
        await ctx.db
          .update(outreach)
          .set({
            status: "replied",
            sequenceStatus: "stopped",
            repliedAt: o.repliedAt ?? now,
            nextActionAt: null,
            nextActionType: null,
          })
          .where(eq(outreach.id, o.id));
        if (o.contactId) {
          await ctx.db
            .update(contacts)
            .set({ leadStatus: "unqualified", leadStatusChangedAt: now })
            .where(and(eq(contacts.id, o.contactId), inArray(contacts.leadStatus, ["new", "contacted"])));
        }
        revalidatePath("/leads");
        break;
      case "resume": {
        // Not a real answer (an out-of-office): pick the sequence up again.
        if (o.sequenceStatus !== "paused" || !o.firstSentAt || !o.lastSentAt) {
          throw new ActionError("Only a paused sequence can be resumed.");
        }
        const due = nextFollowUpAfter(o.step - 1, o.lastSentAt);
        const left = o.step <= MAX_FOLLOW_UPS;
        await ctx.db
          .update(outreach)
          .set({
            // A follow-up drafted before the reply comes back for approval.
            status: o.subject && o.body ? "draft_ready" : "sent",
            sequenceStatus: "active",
            repliedAt: null,
            nextActionAt: due > now ? due : now,
            nextActionType: left ? "follow_up" : null,
          })
          .where(eq(outreach.id, o.id));
        break;
      }
      case "opted_out":
        await ctx.db
          .update(outreach)
          .set({
            status: "opted_out",
            sequenceStatus: "stopped",
            optedOutAt: now,
            nextActionAt: null,
            nextActionType: null,
            subject: null,
            body: null,
          })
          .where(eq(outreach.id, o.id));
        // Also blocks campaigns and sequences to this lead.
        if (o.contactId) {
          await ctx.db
            .update(contacts)
            .set({ marketingOptOutAt: now })
            .where(eq(contacts.id, o.contactId));
        }
        break;
      case "skipped":
        if (o.firstSentAt) throw new ActionError("Already mailed; mark it replied or opted out instead.");
        await ctx.db.update(outreach).set({ status: "skipped" }).where(eq(outreach.id, o.id));
        // Still in review: dismiss it too, so it leaves the list, saved
        // searches never suggest it again and the finder learns from it.
        await ctx.db
          .update(prospects)
          .set({
            status: "dismissed",
            dismissReason: "other",
            dismissNote: "Not a fit after outreach research",
            reviewedAt: now,
          })
          .where(and(eq(prospects.id, o.prospectId), eq(prospects.status, "new")));
        // Already a lead: close it as unqualified.
        if (o.contactId) {
          await ctx.db
            .update(contacts)
            .set({ leadStatus: "unqualified", leadStatusChangedAt: now })
            .where(and(eq(contacts.id, o.contactId), inArray(contacts.leadStatus, ["new", "contacted"])));
        }
        revalidatePath("/leads/prospects");
        revalidatePath("/leads");
        break;
      case "reopen":
        if (o.status === "opted_out") throw new ActionError("They opted out; that can't be undone here.");
        if (o.status === "queued") throw new ActionError("This one is still in the send queue.");
        await ctx.db
          .update(outreach)
          .set(
            o.firstSentAt
              ? {
                  status: "sent",
                  sequenceStatus: "active",
                  repliedAt: null,
                  nextActionAt: o.step > MAX_FOLLOW_UPS ? null : now,
                  nextActionType: o.step > MAX_FOLLOW_UPS ? null : "follow_up",
                }
              : { status: o.subject ? "draft_ready" : "enriched", sequenceStatus: "not_started" },
          )
          .where(eq(outreach.id, o.id));
        break;
    }
    revalidate(parsedInput.prospectId);
    return { ok: true };
  });

/** Throw away a follow-up draft without sending it. */
export const discardDraftAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o) throw new ActionError("Nothing to discard.");
    await ctx.db
      .update(outreach)
      .set({
        status: o.sequenceStatus === "answered" ? "replied" : o.firstSentAt ? "sent" : "enriched",
        subject: null,
        body: null,
      })
      .where(eq(outreach.id, o.id));
    revalidate(parsedInput.prospectId);
    return { ok: true };
  });

// --- Exclusion list and send settings ---------------------------------------

function revalidateExclusions() {
  revalidatePath("/leads/outreach/exclusions");
}

/** Adds an address or a whole domain to the exclusion list. */
export const addExclusionAction = workspaceActionClient
  .inputSchema(exclusionSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .insert(outreachExclusions)
      .values({
        workspaceId: ctx.workspaceId,
        value: parsedInput.value,
        reason: parsedInput.reason,
        note: parsedInput.note || null,
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [outreachExclusions.workspaceId, outreachExclusions.value],
        set: { reason: parsedInput.reason, note: parsedInput.note || null },
      });
    revalidateExclusions();
    return { ok: true };
  });

export const removeExclusionAction = workspaceActionClient
  .inputSchema(exclusionIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(outreachExclusions)
      .where(and(eq(outreachExclusions.id, parsedInput.id), eq(outreachExclusions.workspaceId, ctx.workspaceId)));
    revalidateExclusions();
    return { ok: true };
  });

export const setRegionsAction = workspaceActionClient
  .inputSchema(regionsSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .insert(outreachSettings)
      .values({ workspaceId: ctx.workspaceId, regions: parsedInput.regions })
      .onConflictDoUpdate({
        target: outreachSettings.workspaceId,
        set: { regions: parsedInput.regions },
      });
    revalidateExclusions();
    return { ok: true };
  });

export const setDailyLimitAction = workspaceActionClient
  .inputSchema(dailyLimitSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .insert(outreachSettings)
      .values({ workspaceId: ctx.workspaceId, dailyLimit: parsedInput.dailyLimit })
      .onConflictDoUpdate({
        target: outreachSettings.workspaceId,
        set: { dailyLimit: parsedInput.dailyLimit },
      });
    revalidateExclusions();
    revalidatePath("/leads/outreach");
    return { ok: true };
  });

/**
 * The mail bounced: the address goes on the exclusion list as a bounce, so
 * no outreach ever mails it again, and this sequence stops.
 */
export const markBouncedAction = workspaceActionClient
  .inputSchema(prospectIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o?.recipientEmail) throw new ActionError("No address to mark.");
    await ctx.db
      .insert(outreachExclusions)
      .values({
        workspaceId: ctx.workspaceId,
        value: o.recipientEmail.toLowerCase(),
        reason: "bounce",
        createdBy: ctx.userId,
      })
      .onConflictDoUpdate({
        target: [outreachExclusions.workspaceId, outreachExclusions.value],
        set: { reason: "bounce" },
      });
    await dequeue(ctx, o.id);
    await ctx.db
      .update(outreach)
      .set({ status: "blocked", sequenceStatus: "stopped", nextActionAt: null, nextActionType: null })
      .where(eq(outreach.id, o.id));
    revalidate(parsedInput.prospectId);
    revalidateExclusions();
    return { ok: true };
  });

// --- Replies we couldn't place ---------------------------------------------

/**
 * Puts an unplaced answer on the outreach it belongs to: the mail moves to
 * that lead and the sequence pauses, as for any answer.
 */
export const assignUnmatchedAction = workspaceActionClient
  .inputSchema(assignUnmatchedSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [msg] = await ctx.db
      .select()
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.id, parsedInput.messageId),
          eq(outreachMessages.workspaceId, ctx.workspaceId),
          eq(outreachMessages.category, "unmatched"),
        ),
      )
      .limit(1);
    if (!msg?.emailMessageId) throw new ActionError("That mail is no longer on the list.");
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o?.firstSentAt) throw new ActionError("No mail was sent to this prospect yet.");

    const [lead] = o.contactId
      ? await ctx.db
          .select({ companyId: contacts.companyId })
          .from(contacts)
          .where(eq(contacts.id, o.contactId))
          .limit(1)
      : [];
    await ctx.db
      .update(emailMessages)
      .set({ contactId: o.contactId, companyId: lead?.companyId ?? null })
      .where(eq(emailMessages.id, msg.emailMessageId));
    await ctx.db
      .update(outreachMessages)
      .set({ outreachId: o.id, contactId: o.contactId, category: null })
      .where(eq(outreachMessages.id, msg.id));
    if (o.sequenceStatus === "active" && ["sent", "queued", "draft_ready"].includes(o.status)) {
      await markReplied(ctx.db, o, { id: msg.emailMessageId, sentAt: msg.sentAt ?? new Date() });
    }

    revalidatePath("/leads/outreach/unmatched");
    revalidate(parsedInput.prospectId);
    if (o.contactId) revalidatePath(`/contacts/${o.contactId}`);
    return { ok: true };
  });

/** Not an answer to outreach after all: off the list (the mail itself stays). */
export const dismissUnmatchedAction = workspaceActionClient
  .inputSchema(exclusionIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(outreachMessages)
      .where(
        and(
          eq(outreachMessages.id, parsedInput.id),
          eq(outreachMessages.workspaceId, ctx.workspaceId),
          eq(outreachMessages.category, "unmatched"),
        ),
      );
    revalidatePath("/leads/outreach/unmatched");
    revalidatePath("/leads/outreach");
    return { ok: true };
  });

// --- Call and LinkedIn tasks (phase 5) ---------------------------------------

async function loadTask(ctx: Ctx, taskId: string) {
  const [task] = await ctx.db
    .select()
    .from(outreachTasks)
    .where(and(eq(outreachTasks.id, taskId), eq(outreachTasks.workspaceId, ctx.workspaceId)))
    .limit(1);
  if (!task) throw new ActionError("Task not found.");
  if (task.status !== "open") throw new ActionError("This task was already closed.");
  return task;
}

function revalidateTasks(task: { outreachId: string | null; contactId: string | null }) {
  revalidatePath("/leads/outreach/tasks");
  revalidatePath("/leads/outreach");
  if (task.contactId) revalidatePath(`/contacts/${task.contactId}`);
}

/**
 * Ticks off a task. A call or LinkedIn task asks how it went; that attempt
 * goes into the lead's history as a contact moment on that channel, and
 * "interested" / "not interested" close the mail sequence the same way a
 * written answer would.
 */
export const completeTaskAction = workspaceActionClient
  .inputSchema(completeTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const task = await loadTask(ctx, parsedInput.taskId);
    const now = new Date();

    if (needsOutcome(task.type) && !parsedInput.outcome) {
      throw new ActionError("Say how it went first.");
    }

    if (needsOutcome(task.type) && parsedInput.outcome) {
      await ctx.db.insert(outreachMessages).values({
        workspaceId: ctx.workspaceId,
        contactId: task.contactId,
        outreachId: task.outreachId,
        direction: "out",
        channel: task.type === "call" ? "phone" : "linkedin",
        status: "sent",
        category: parsedInput.outcome,
        body: parsedInput.note || null,
        sentAt: now,
        userId: ctx.userId,
      });

      const effect = outcomeEffect(parsedInput.outcome);
      if (effect && task.outreachId) {
        await dequeue(ctx, task.outreachId);
        await ctx.db
          .update(outreach)
          .set({
            status: "replied",
            sequenceStatus: effect,
            repliedAt: effect === "answered" ? now : undefined,
            nextActionAt: null,
            nextActionType: null,
            subject: null,
            body: null,
          })
          .where(and(eq(outreach.id, task.outreachId), eq(outreach.workspaceId, ctx.workspaceId)));
      }
      if (effect === "answered" && task.contactId && task.outreachId) {
        // Interest on the phone opens the funnel like a written yes.
        const [pr] = await ctx.db
          .select({ name: prospects.name })
          .from(outreach)
          .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
          .where(eq(outreach.id, task.outreachId))
          .limit(1);
        await ensureFunnelDeal(ctx.db, {
          workspaceId: ctx.workspaceId,
          contactId: task.contactId,
          title: pr?.name ?? "Outreach",
          userId: ctx.userId,
        });
        revalidatePath("/deals");
      }
      if (effect === "stopped" && task.contactId) {
        await ctx.db
          .update(contacts)
          .set({ leadStatus: "unqualified", leadStatusChangedAt: now })
          .where(and(eq(contacts.id, task.contactId), inArray(contacts.leadStatus, ["new", "contacted"])));
        revalidatePath("/leads");
      }
    }

    await ctx.db
      .update(outreachTasks)
      .set({
        status: "done",
        outcome: parsedInput.outcome ?? null,
        note: parsedInput.note || task.note,
        completedAt: now,
      })
      .where(eq(outreachTasks.id, task.id));

    revalidateTasks(task);
    return { ok: true };
  });

/** Off the list without logging a contact moment. */
export const skipTaskAction = workspaceActionClient
  .inputSchema(skipTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const task = await loadTask(ctx, parsedInput.taskId);
    await ctx.db
      .update(outreachTasks)
      .set({ status: "skipped", note: parsedInput.note || task.note, completedAt: new Date() })
      .where(eq(outreachTasks.id, task.id));
    revalidateTasks(task);
    return { ok: true };
  });

/** The Calendly link the AI reply drafts point interested leads at. */
export const setBookingUrlAction = workspaceActionClient
  .inputSchema(bookingUrlSchema)
  .action(async ({ parsedInput, ctx }) => {
    const bookingUrl = parsedInput.bookingUrl || null;
    await ctx.db
      .insert(outreachSettings)
      .values({ workspaceId: ctx.workspaceId, bookingUrl })
      .onConflictDoUpdate({ target: outreachSettings.workspaceId, set: { bookingUrl } });
    revalidateExclusions();
    return { ok: true };
  });
