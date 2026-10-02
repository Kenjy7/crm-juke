"use server";

import { and, eq, gte, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { completeJson } from "@/lib/ai/openai";
import { companies, contacts, emailMessages, outreach, prospects } from "@/lib/db/schema";
import { checkRateLimit } from "@/lib/rate-limit";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { canSendEmail, sendAsUser } from "@/features/mail-accounts/send";
import { createLeadFromProspect } from "@/features/prospects/convert";
import { AnalysisFormatError, analyzeOutreach } from "./analyze";
import { enrichProspect, firstNameFromEmail, suggestRecipient } from "./enrich";
import {
  DAILY_SEND_LIMIT,
  findReply,
  markReplied,
  MAX_FOLLOW_UPS,
  nextFollowUpAfter,
} from "./follow-up";
import { recordSentMail } from "./messages";
import {
  draftSystem,
  draftUser,
  followUpSystem,
  followUpUser,
  tidy,
  withFooter,
} from "./prompts";
import {
  draftOptionsSchema,
  draftSchema,
  followUpSchema,
  prospectIdSchema,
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

    const raw = await completeJson({
      system: followUpSystem(o.step),
      user: followUpUser((o.analysis ?? {}) as Analysis, o.firstBody),
      maxTokens: 500,
      temperature: 0.3,
    });
    const draft = parseJson(raw, followUpSchema);

    await ctx.db
      .update(outreach)
      .set({
        status: "draft_ready",
        subject: o.firstSubject ? `Re: ${o.firstSubject.replace(/^re:\s*/i, "")}` : "Opvolging",
        body: withFooter(tidy(draft.body)),
      })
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
 * Sends the approved draft from your own mailbox. The first send turns the
 * prospect into a lead (if it wasn't one yet) so replies land on it.
 */
export const sendOutreachAction = workspaceActionClient
  .inputSchema(sendSchema)
  .action(async ({ parsedInput, ctx }) => {
    const p = await loadProspect(ctx, parsedInput.prospectId);
    const o = await loadOutreach(ctx, p.id);
    if (!o || o.status !== "draft_ready") throw new ActionError("There is no draft to send.");
    const to = parsedInput.recipientEmail.toLowerCase();

    const sender = { userId: ctx.userId, workspaceId: ctx.workspaceId };
    if (!(await canSendEmail(sender))) {
      throw new ActionError("Email is not set up. Connect your mailbox in Settings → Email.");
    }

    // Never write to someone who asked us to stop, or twice to one inbox.
    const [optedOut] = await ctx.db
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(
          eq(contacts.workspaceId, ctx.workspaceId),
          eq(sql`lower(${contacts.email})`, to),
          isNotNull(contacts.marketingOptOutAt),
        ),
      )
      .limit(1);
    const [otherOutreach] = await ctx.db
      .select({ status: outreach.status, prospectId: outreach.prospectId })
      .from(outreach)
      .where(
        and(
          eq(outreach.workspaceId, ctx.workspaceId),
          eq(outreach.recipientEmail, to),
          ne(outreach.id, o.id),
          isNotNull(outreach.firstSentAt),
        ),
      )
      .limit(1);
    if (optedOut || otherOutreach?.status === "opted_out") {
      throw new ActionError(`${to} asked not to be mailed anymore.`);
    }
    if (otherOutreach) {
      throw new ActionError(`${to} already got an outreach mail for another prospect.`);
    }

    if (o.step > 0) {
      const reply = await findReply(ctx.db, o);
      if (reply) {
        await markReplied(ctx.db, o, reply);
        revalidate(p.id);
        throw new ActionError("They replied in the meantime. The follow-up was not sent.");
      }
    }

    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const [{ sentToday } = { sentToday: 0 }] = await ctx.db
      .select({ sentToday: sql<number>`count(*)::int` })
      .from(outreach)
      .where(and(eq(outreach.workspaceId, ctx.workspaceId), gte(outreach.lastSentAt, dayStart)));
    if (sentToday >= DAILY_SEND_LIMIT) {
      throw new ActionError(
        `Already ${sentToday} outreach mails today. Send the rest tomorrow to protect your mail reputation.`,
      );
    }

    // The lead the mail belongs to.
    let contactId = o.contactId ?? p.contactId;
    let companyId = p.companyId;
    if (!contactId) {
      const created = await createLeadFromProspect(ctx.db, p, ctx.userId);
      if (!created) throw new ActionError("Could not create the lead.");
      contactId = created.contactId;
      companyId = created.companyId;
    }
    const [lead] = await ctx.db
      .select({ email: contacts.email, leadStatus: contacts.leadStatus })
      .from(contacts)
      .where(and(eq(contacts.id, contactId), isNull(contacts.deletedAt)))
      .limit(1);
    if (lead && !lead.email) {
      await ctx.db.update(contacts).set({ email: to }).where(eq(contacts.id, contactId));
    }

    const result = await sendAsUser(sender, {
      to,
      subject: parsedInput.subject,
      text: parsedInput.body,
    }).catch((e: unknown) => {
      // The action's transaction rolls back on a throw, so the server log
      // is where a failed send stays visible.
      console.error("[outreach] send failed", { outreachId: o.id, to, step: o.step + 1, error: e });
      throw new ActionError(e instanceof Error ? e.message : "Send failed");
    });

    const now = new Date();
    const [mail] = await ctx.db.insert(emailMessages).values({
      workspaceId: ctx.workspaceId,
      direction: "outbound",
      status: "sent",
      messageId: result.messageId,
      fromEmail: result.fromEmail,
      mailAccountId: result.mailAccountId,
      toEmails: [to],
      subject: parsedInput.subject,
      textBody: parsedInput.body,
      contactId,
      companyId,
      userId: ctx.userId,
      threadKey: result.threadKey ?? null,
    }).returning({ id: emailMessages.id });

    await recordSentMail(ctx.db, {
      workspaceId: ctx.workspaceId,
      contactId,
      outreachId: o.id,
      emailMessageId: mail!.id,
      messageId: result.messageId ?? null,
      subject: parsedInput.subject,
      body: parsedInput.body,
      step: o.step + 1,
      sentAt: now,
      userId: ctx.userId,
    });
    console.info("[outreach] sent", { outreachId: o.id, to, step: o.step + 1 });

    if (lead?.leadStatus === "new") {
      await ctx.db
        .update(contacts)
        .set({ leadStatus: "contacted", leadStatusChangedAt: now })
        .where(eq(contacts.id, contactId));
    }

    const first = o.step === 0;
    await ctx.db
      .update(outreach)
      .set({
        status: "sent",
        contactId,
        recipientEmail: to,
        contactName: parsedInput.contactName || null,
        salutation: parsedInput.salutation,
        step: o.step + 1,
        lastSentAt: now,
        sequenceStatus: "active",
        // After the last follow-up the date stays, so the sequence closes
        // as "no reply" then, but there's nothing left to do.
        nextActionAt: nextFollowUpAfter(o.step, now),
        nextActionType: o.step < MAX_FOLLOW_UPS ? "follow_up" : null,
        subject: null,
        body: null,
        ...(first
          ? { firstSubject: parsedInput.subject, firstBody: parsedInput.body, firstSentAt: now }
          : {}),
      })
      .where(eq(outreach.id, o.id));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "contact",
      objectId: contactId,
      metadata: {
        email_subject: parsedInput.subject,
        email_to: to,
        outreach: first ? "first_mail" : `follow_up_${o.step}`,
      },
    });

    revalidate(p.id);
    revalidatePath(`/contacts/${contactId}`);
    revalidatePath("/leads");
    revalidatePath("/inbox");
    return { contactId };
  });

const outcomeSchema = prospectIdSchema.extend({
  outcome: z.enum(["replied", "opted_out", "skipped", "reopen"]),
});

/** Manual outcomes: they answered elsewhere, asked to stop, or not a fit. */
export const setOutreachOutcomeAction = workspaceActionClient
  .inputSchema(outcomeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const o = await loadOutreach(ctx, parsedInput.prospectId);
    if (!o) throw new ActionError("Research the prospect first.");
    const now = new Date();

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
        status: o.firstSentAt ? "sent" : "enriched",
        subject: null,
        body: null,
      })
      .where(eq(outreach.id, o.id));
    revalidate(parsedInput.prospectId);
    return { ok: true };
  });
