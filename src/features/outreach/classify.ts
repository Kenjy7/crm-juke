import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { completeJson, isOpenAiConfigured } from "@/lib/ai/openai";
import { db } from "@/lib/db";
import {
  contacts,
  emailMessages,
  outreach,
  outreachExclusions,
  outreachMessages,
  outreachSettings,
  outreachTasks,
  prospects,
} from "@/lib/db/schema";
import { notify } from "./notify";
import {
  classificationNote,
  effectiveCategory,
  parseClassification,
  recontactDate,
  resumeDate,
  UNCLEAR,
  type Classification,
} from "./classify-rules";
import { MAX_FOLLOW_UPS } from "./follow-up";
import { ensureFunnelDeal } from "./funnel";
import { classifySystem, classifyUser } from "./prompts";
import { brusselsDateString, type TaskType } from "./task-rules";

// Phase 4: every linked answer goes through the AI once, right after the
// reply paused the sequence. Whatever happens here, nothing is ever sent
// without approval: the proposed reply is a draft, and on any failure the
// sequence simply stays paused with the manual review buttons.

const todayBrussels = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date());

async function askModel(sentMail: string, incoming: string, bookingUrl: string | null): Promise<Classification> {
  const opts = {
    system: classifySystem(todayBrussels(), bookingUrl),
    user: classifyUser(sentMail, incoming),
    maxTokens: 600,
    temperature: 0,
  };
  // Invalid JSON gets one retry, then the answer counts as "onduidelijk".
  for (let attempt = 0; attempt < 2; attempt++) {
    const parsed = parseClassification(await completeJson(opts));
    if (parsed) return parsed;
  }
  return UNCLEAR;
}

/**
 * Classifies the reply that just paused this sequence and applies the
 * category's action. `userId` is who gets the notification and the task:
 * the owner of the synced mailbox.
 */
export async function classifyReply(o: {
  workspaceId: string;
  outreachId: string;
  emailMessageId: string;
  userId: string;
}) {
  if (!isOpenAiConfigured()) return;
  try {
    const [row] = await db
      .select({ out: outreach, prospectName: prospects.name })
      .from(outreach)
      .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
      .where(and(eq(outreach.id, o.outreachId), eq(outreach.workspaceId, o.workspaceId)))
      .limit(1);
    // Only a freshly paused sequence: anything else was already judged.
    if (!row || row.out.sequenceStatus !== "paused") return;

    const [incoming] = await db
      .select({ text: emailMessages.textBody, subject: emailMessages.subject, from: emailMessages.fromEmail })
      .from(emailMessages)
      .where(eq(emailMessages.id, o.emailMessageId))
      .limit(1);
    if (!incoming?.text?.trim()) return;

    const [lastSent] = await db
      .select({ body: outreachMessages.body })
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.outreachId, o.outreachId),
          eq(outreachMessages.direction, "out"),
          eq(outreachMessages.status, "sent"),
        ),
      )
      .orderBy(desc(outreachMessages.sentAt))
      .limit(1);

    const [settings] = await db
      .select({ bookingUrl: outreachSettings.bookingUrl })
      .from(outreachSettings)
      .where(eq(outreachSettings.workspaceId, o.workspaceId))
      .limit(1);
    const c = await askModel(
      lastSent?.body ?? row.out.firstBody ?? "",
      incoming.text.slice(0, 8_000),
      settings?.bookingUrl ?? null,
    );
    const category = effectiveCategory(c);
    await apply({ ...o, out: row.out, prospectName: row.prospectName, fromEmail: incoming.from }, c, category);
    console.info("[outreach] classified", { outreachId: o.outreachId, category, zekerheid: c.zekerheid });
  } catch (e) {
    // The sequence stays paused; the manual buttons remain.
    console.error("[outreach] classify failed", { outreachId: o.outreachId, error: e });
  }
}

type Ctx = {
  workspaceId: string;
  outreachId: string;
  emailMessageId: string;
  userId: string;
  out: typeof outreach.$inferSelect;
  prospectName: string;
  fromEmail: string | null;
};

async function apply(ctx: Ctx, c: Classification, category: string) {
  const now = new Date();
  const link = `/leads/outreach/${ctx.out.prospectId}`;

  // The category lands on the reply row, so the timeline shows the verdict.
  await db
    .update(outreachMessages)
    .set({ category })
    .where(
      and(eq(outreachMessages.outreachId, ctx.outreachId), eq(outreachMessages.emailMessageId, ctx.emailMessageId)),
    );

  const stopLead = async () => {
    if (!ctx.out.contactId) return;
    await db
      .update(contacts)
      .set({ leadStatus: "unqualified", leadStatusChangedAt: now })
      .where(and(eq(contacts.id, ctx.out.contactId), inArray(contacts.leadStatus, ["new", "contacted"])));
  };
  const makeTask = async (title: string, type: TaskType = "review", dueDate = brusselsDateString(now)) => {
    await db.insert(outreachTasks).values({
      workspaceId: ctx.workspaceId,
      contactId: ctx.out.contactId,
      outreachId: ctx.outreachId,
      type,
      dueDate,
      note: `${title} · ${classificationNote(c)}`.slice(0, 500),
      assigneeId: ctx.userId,
    });
    await notify({
      workspaceId: ctx.workspaceId,
      userId: ctx.userId,
      type: "task_assigned",
      title,
      body: c.samenvatting || null,
      link,
    });
  };

  switch (category) {
    case "interesse":
    case "vraag": {
      // The proposed reply becomes a draft you approve; never auto-sent.
      const proposed = c.voorgesteld_antwoord?.trim() || null;
      await db
        .update(outreach)
        .set({
          status: proposed ? "draft_ready" : "replied",
          sequenceStatus: "answered",
          nextActionAt: null,
          nextActionType: null,
          ...(proposed
            ? {
                subject: ctx.out.firstSubject
                  ? `Re: ${ctx.out.firstSubject.replace(/^re:\s*/i, "")}`
                  : "Re: uw antwoord",
                body: proposed,
              }
            : {}),
        })
        .where(eq(outreach.id, ctx.outreachId));
      await notify({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        type: "outreach_reply",
        title: `${ctx.prospectName} reageerde: ${category === "vraag" ? "een vraag" : "interesse"}`,
        body: c.samenvatting || null,
        link,
      });
      // Interest opens the sales funnel: the lead gets a deal to drag
      // through the stages (phase 6).
      if (category === "interesse" && ctx.out.contactId) {
        await ensureFunnelDeal(db, {
          workspaceId: ctx.workspaceId,
          contactId: ctx.out.contactId,
          title: ctx.prospectName,
          userId: ctx.userId,
        });
      }
      break;
    }
    case "later": {
      const at = recontactDate(c, now);
      await db
        .update(outreach)
        .set({
          status: "replied",
          sequenceStatus: "stopped",
          nextActionAt: at,
          nextActionType: "recontact",
          subject: null,
          body: null,
        })
        .where(eq(outreach.id, ctx.outreachId));
      // On the task list for that day, so "get back to them" can't slip.
      await db.insert(outreachTasks).values({
        workspaceId: ctx.workspaceId,
        contactId: ctx.out.contactId,
        outreachId: ctx.outreachId,
        type: "recontact",
        dueDate: brusselsDateString(at),
        note: c.samenvatting || null,
        assigneeId: ctx.userId,
      });
      break;
    }
    case "doorverwezen": {
      const p = c.nieuwe_contactpersoon;
      const who = [p?.naam, p?.email, p?.functie].filter(Boolean).join(", ") || "onbekend";
      await db
        .update(outreach)
        .set({ status: "replied", sequenceStatus: "answered", nextActionAt: null, nextActionType: null })
        .where(eq(outreach.id, ctx.outreachId));
      await makeTask(`Doorverwezen bij ${ctx.prospectName}: contacteer ${who}`);
      break;
    }
    case "niet_geinteresseerd":
      await db
        .update(outreach)
        .set({
          status: "replied",
          sequenceStatus: "stopped",
          nextActionAt: null,
          nextActionType: null,
          subject: null,
          body: null,
        })
        .where(eq(outreach.id, ctx.outreachId));
      await stopLead();
      break;
    case "afmelden": {
      const address = (ctx.out.recipientEmail ?? ctx.fromEmail)?.toLowerCase();
      if (address) {
        await db
          .insert(outreachExclusions)
          .values({ workspaceId: ctx.workspaceId, value: address, note: "Vroeg om geen mails meer (AI)" })
          .onConflictDoNothing();
      }
      await db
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
        .where(eq(outreach.id, ctx.outreachId));
      if (ctx.out.contactId) {
        await db.update(contacts).set({ marketingOptOutAt: now }).where(eq(contacts.id, ctx.out.contactId));
      }
      break;
    }
    case "afwezig": {
      // Not an answer: the sequence picks up after they're back.
      const left = ctx.out.step <= MAX_FOLLOW_UPS;
      await db
        .update(outreach)
        .set({
          status: ctx.out.subject && ctx.out.body ? "draft_ready" : "sent",
          sequenceStatus: "active",
          repliedAt: null,
          nextActionAt: resumeDate(c, now),
          nextActionType: left ? "follow_up" : null,
        })
        .where(eq(outreach.id, ctx.outreachId));
      break;
    }
    case "bounce": {
      const address = ctx.out.recipientEmail?.toLowerCase();
      if (address) {
        await db
          .insert(outreachExclusions)
          .values({ workspaceId: ctx.workspaceId, value: address, reason: "bounce" })
          .onConflictDoUpdate({
            target: [outreachExclusions.workspaceId, outreachExclusions.value],
            set: { reason: "bounce" },
          });
      }
      await db
        .update(outreach)
        .set({ status: "blocked", sequenceStatus: "stopped", nextActionAt: null, nextActionType: null })
        .where(eq(outreach.id, ctx.outreachId));
      break;
    }
    default:
      // "onduidelijk": stays paused with the review buttons; you get a task.
      await makeTask(`Beoordeel het antwoord van ${ctx.prospectName}`);
  }

  // RLS-loze cron writes: the pages re-read on load, no revalidate needed.
}
