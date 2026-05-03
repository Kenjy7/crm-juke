"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  activities,
  companies,
  contacts,
  deals,
  notes,
} from "@/lib/db/schema";
import {
  AI_MODEL,
  AiUnavailableError,
  getAnthropic,
} from "@/lib/ai/client";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { describeActivity } from "@/features/activity/utils";
import { formatCents, formatDateString } from "@/lib/format";
import { COUNTRY_NAMES } from "@/lib/countries";
import { checkRateLimit } from "@/lib/rate-limit";

const recordTypeEnum = z.enum(["deal", "company", "contact"]);

const summarizeInput = z.object({
  type: recordTypeEnum,
  id: z.uuid(),
});

const suggestQuoteSubjectInput = z.object({
  lines: z
    .array(z.object({ description: z.string().min(1).max(500) }))
    .min(1)
    .max(50),
  customerName: z.string().max(200).optional(),
});

export type RecordSummary = {
  summary: string;
  nextSteps: string[];
};

const summaryJsonSchema = z.object({
  summary: z.string().min(1),
  nextSteps: z.array(z.string().min(1)).min(1).max(5),
});

const SYSTEM_PROMPT = `You are a CRM assistant for a Belgian freelance developer/agency.
The user runs solo or with a small team and uses this CRM to track sales opportunities, customers, and contacts.
You write concise, business-formal copy. Avoid filler, hedging, and pleasantries.
You write in the same language as the input (Dutch or English) — when mixed, prefer the language used in the most recent activity.
Always respond with strict JSON matching: {"summary": string, "nextSteps": string[]}.
- "summary": 2 to 4 sentences. Cover the current situation, what's blocking, what's at stake. No headings.
- "nextSteps": 2 to 4 short imperative sentences (max ~14 words each). Concrete actions the user should take this week. No platitudes.
Do not invent facts. If context is sparse, say so honestly inside the summary instead of fabricating.`;

const QUOTE_SUBJECT_SYSTEM = `You write subject lines for B2B sales quotes.
Return ONLY the subject line — no quotes, no prefix, no explanation. Maximum 80 characters.
Match the language of the line items (Dutch or English).
Be specific and concrete; mention the deliverable or service category. Skip filler like "Quote for".`;

type Tx = Parameters<
  Parameters<typeof workspaceActionClient.action>[0]
>[0]["ctx"]["db"];

async function buildDealContext(tx: Tx, workspaceId: string, id: string) {
  const [row] = await tx
    .select({
      deal: deals,
      company: companies,
      contact: contacts,
    })
    .from(deals)
    .leftJoin(companies, eq(companies.id, deals.companyId))
    .leftJoin(contacts, eq(contacts.id, deals.contactId))
    .where(
      and(
        eq(deals.id, id),
        eq(deals.workspaceId, workspaceId),
        isNull(deals.deletedAt),
      ),
    )
    .limit(1);

  if (!row) return null;

  const [noteRows, activityRows] = await Promise.all([
    tx
      .select()
      .from(notes)
      .where(eq(notes.dealId, id))
      .orderBy(desc(notes.createdAt))
      .limit(20),
    tx
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.objectType, "deal"),
          eq(activities.objectId, id),
        ),
      )
      .orderBy(desc(activities.createdAt))
      .limit(20),
  ]);

  const { deal, company, contact } = row;
  const customerLine = company
    ? `${company.name}${company.country ? ` (${company.country})` : ""}`
    : "—";
  const contactLine = contact
    ? [contact.firstName, contact.lastName].filter(Boolean).join(" ") +
      (contact.role ? ` (${contact.role})` : "")
    : "—";

  return `Record type: deal
- Title: ${deal.title}
- Stage: ${deal.stage}
- Value: ${formatCents(deal.valueCents, deal.currency)}
- Customer: ${customerLine}
- Contact: ${contactLine}
- Expected close: ${formatDateString(deal.expectedCloseDate) ?? "—"}

Activity log (most recent first, up to 20):
${formatActivities(activityRows)}

Notes (most recent first, up to 20):
${formatNotes(noteRows)}`;
}

async function buildCompanyContext(tx: Tx, workspaceId: string, id: string) {
  const [company] = await tx
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.id, id),
        eq(companies.workspaceId, workspaceId),
        isNull(companies.deletedAt),
      ),
    )
    .limit(1);

  if (!company) return null;

  const [contactRows, dealRows, noteRows, activityRows] = await Promise.all([
    tx
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.companyId, id),
          isNull(contacts.deletedAt),
        ),
      )
      .limit(10),
    tx
      .select()
      .from(deals)
      .where(
        and(
          eq(deals.companyId, id),
          isNull(deals.deletedAt),
        ),
      )
      .orderBy(desc(deals.updatedAt))
      .limit(10),
    tx
      .select()
      .from(notes)
      .where(eq(notes.companyId, id))
      .orderBy(desc(notes.createdAt))
      .limit(20),
    tx
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.objectType, "company"),
          eq(activities.objectId, id),
        ),
      )
      .orderBy(desc(activities.createdAt))
      .limit(20),
  ]);

  const country = company.country
    ? COUNTRY_NAMES[company.country] ?? company.country
    : "—";

  const dealList = dealRows.length
    ? dealRows
        .map(
          (d) =>
            `  · ${d.title} — ${d.stage} — ${formatCents(d.valueCents, d.currency)}`,
        )
        .join("\n")
    : "  (no deals yet)";

  const contactList = contactRows.length
    ? contactRows
        .map(
          (c) =>
            `  · ${[c.firstName, c.lastName].filter(Boolean).join(" ")}${c.role ? ` (${c.role})` : ""}${c.email ? ` — ${c.email}` : ""}`,
        )
        .join("\n")
    : "  (no contacts attached)";

  return `Record type: company
- Name: ${company.name}
- Industry: ${company.industry ?? "—"}
- Country: ${country}
- VAT: ${company.vatNumber ?? "—"}

Contacts at this company:
${contactList}

Deals with this company:
${dealList}

Activity log (most recent first, up to 20):
${formatActivities(activityRows)}

Notes (most recent first, up to 20):
${formatNotes(noteRows)}`;
}

async function buildContactContext(tx: Tx, workspaceId: string, id: string) {
  const [row] = await tx
    .select({ contact: contacts, company: companies })
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(
      and(
        eq(contacts.id, id),
        eq(contacts.workspaceId, workspaceId),
        isNull(contacts.deletedAt),
      ),
    )
    .limit(1);

  if (!row) return null;

  const [dealRows, noteRows, activityRows] = await Promise.all([
    tx
      .select()
      .from(deals)
      .where(and(eq(deals.contactId, id), isNull(deals.deletedAt)))
      .orderBy(desc(deals.updatedAt))
      .limit(10),
    tx
      .select()
      .from(notes)
      .where(eq(notes.contactId, id))
      .orderBy(desc(notes.createdAt))
      .limit(20),
    tx
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.objectType, "contact"),
          eq(activities.objectId, id),
        ),
      )
      .orderBy(desc(activities.createdAt))
      .limit(20),
  ]);

  const { contact, company } = row;
  const fullName = [contact.firstName, contact.lastName].filter(Boolean).join(" ");

  const dealList = dealRows.length
    ? dealRows
        .map(
          (d) =>
            `  · ${d.title} — ${d.stage} — ${formatCents(d.valueCents, d.currency)}`,
        )
        .join("\n")
    : "  (no deals attached)";

  return `Record type: contact
- Name: ${fullName}
- Role: ${contact.role ?? "—"}
- Email: ${contact.email ?? "—"}
- Phone: ${contact.phone ?? "—"}
- Company: ${company?.name ?? "—"}

Deals with this contact:
${dealList}

Activity log (most recent first, up to 20):
${formatActivities(activityRows)}

Notes (most recent first, up to 20):
${formatNotes(noteRows)}`;
}

function formatActivities(
  rows: { createdAt: Date; verb: string; objectType: string; objectId: string; metadata: Record<string, unknown> }[],
) {
  if (rows.length === 0) return "(no activity yet)";
  return rows
    .map((a) => {
      const desc = describeActivity({
        ...a,
        verb: a.verb as never,
        objectType: a.objectType as never,
      } as never);
      return `- ${a.createdAt.toISOString().slice(0, 10)} — ${desc.text}`;
    })
    .join("\n");
}

function formatNotes(rows: { createdAt: Date; content: string }[]) {
  if (rows.length === 0) return "(no notes yet)";
  return rows
    .map(
      (n) =>
        `- ${n.createdAt.toISOString().slice(0, 10)}\n  ${n.content.replace(/\n/g, "\n  ")}`,
    )
    .join("\n");
}

export const summarizeRecordAction = workspaceActionClient
  .inputSchema(summarizeInput)
  .action(async ({ parsedInput, ctx }): Promise<RecordSummary> => {
    const client = getAnthropic();
    if (!client) throw new AiUnavailableError();

    const limit = await checkRateLimit({
      key: `ai:summary:${ctx.userId}`,
      limit: 30,
      windowMinutes: 60,
    });
    if (!limit.ok) {
      throw new ActionError(
        `AI rate limit reached. Try again in ${limit.retryAfterSeconds}s.`,
      );
    }

    const context =
      parsedInput.type === "deal"
        ? await buildDealContext(ctx.db, ctx.workspaceId, parsedInput.id)
        : parsedInput.type === "company"
          ? await buildCompanyContext(ctx.db, ctx.workspaceId, parsedInput.id)
          : await buildContactContext(ctx.db, ctx.workspaceId, parsedInput.id);

    if (!context) throw new ActionError("Record not found");

    const userPrompt = `${context}\n\nWrite the summary and next steps as strict JSON.`;

    const response = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 600,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    });

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      throw new ActionError("AI returned no usable response");
    }

    const raw = textBlock.text.trim();
    const jsonText = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new ActionError("AI returned malformed JSON");
    }

    const result = summaryJsonSchema.safeParse(parsed);
    if (!result.success) {
      throw new ActionError("AI response did not match expected shape");
    }

    return result.data;
  });

export const suggestQuoteSubjectAction = workspaceActionClient
  .inputSchema(suggestQuoteSubjectInput)
  .action(async ({ parsedInput, ctx }): Promise<{ subject: string }> => {
    const client = getAnthropic();
    if (!client) throw new AiUnavailableError();

    const limit = await checkRateLimit({
      key: `ai:subject:${ctx.userId}`,
      limit: 50,
      windowMinutes: 60,
    });
    if (!limit.ok) {
      throw new ActionError(
        `AI rate limit reached. Try again in ${limit.retryAfterSeconds}s.`,
      );
    }

    const lines = parsedInput.lines
      .map((l, i) => `${i + 1}. ${l.description}`)
      .join("\n");

    const userPrompt = `${parsedInput.customerName ? `Customer: ${parsedInput.customerName}\n` : ""}Quote line items:
${lines}

Return ONLY the subject line, no other text.`;

    const response = await client.messages.create({
      model: AI_MODEL,
      max_tokens: 80,
      system: QUOTE_SUBJECT_SYSTEM,
      messages: [{ role: "user", content: userPrompt }],
    });

    const block = response.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") {
      throw new ActionError("AI returned no usable response");
    }

    const subject = block.text
      .trim()
      .replace(/^["']|["']$/g, "")
      .slice(0, 200);

    if (!subject) throw new ActionError("AI returned an empty subject");

    return { subject };
  });

