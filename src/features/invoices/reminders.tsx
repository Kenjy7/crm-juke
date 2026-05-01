import "server-only";
import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  contacts,
  invoices,
  workspaces,
} from "@/lib/db/schema";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { renderPdfToBuffer } from "@/lib/pdf";
import { getInvoice } from "./queries";
import { InvoiceDocument } from "./pdf/invoice-document";

const DAY_MS = 86_400_000;

// Days past due at which we send a fresh reminder. Each reminder bumps
// reminderCount and updates lastRemindedAt — so the cron can run daily
// without spamming.
const REMINDER_THRESHOLDS = [3, 14, 30] as const;

type ReminderResult = {
  total: number;
  sent: number;
  skipped: { id: string; number: string; reason: string }[];
  errors: { id: string; number: string; message: string }[];
};

function daysPastDue(dueDate: string, today: Date): number {
  const due = new Date(dueDate + "T00:00:00").getTime();
  return Math.floor((today.getTime() - due) / DAY_MS);
}

// Returns the highest threshold reached for this overdue count, or null
// if not yet at any threshold.
function reachedThreshold(daysPastDue: number): number | null {
  let reached: number | null = null;
  for (const t of REMINDER_THRESHOLDS) {
    if (daysPastDue >= t) reached = t;
  }
  return reached;
}

export async function runOverdueReminders(): Promise<ReminderResult> {
  const result: ReminderResult = {
    total: 0,
    sent: 0,
    skipped: [],
    errors: [],
  };

  if (!isEmailConfigured()) {
    return result;
  }

  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);

  // Bypasses RLS — running with service-level access for system jobs.
  const candidates = await db
    .select({
      id: invoices.id,
      number: invoices.number,
      dueDate: invoices.dueDate,
      reminderCount: invoices.reminderCount,
      lastRemindedAt: invoices.lastRemindedAt,
      contactEmail: contacts.email,
      contactFirstName: contacts.firstName,
      companyName: companies.name,
    })
    .from(invoices)
    .leftJoin(contacts, eq(contacts.id, invoices.contactId))
    .leftJoin(companies, eq(companies.id, invoices.companyId))
    .where(
      and(
        isNull(invoices.deletedAt),
        eq(invoices.status, "sent"),
        lt(invoices.dueDate, todayIso),
      ),
    );

  result.total = candidates.length;

  for (const c of candidates) {
    const days = daysPastDue(c.dueDate, today);
    const threshold = reachedThreshold(days);

    if (threshold === null) {
      result.skipped.push({
        id: c.id,
        number: c.number,
        reason: `only ${days}d past due`,
      });
      continue;
    }

    // We've already sent reminders for this threshold or beyond.
    // reminderCount is the number of REMINDER_THRESHOLDS we've passed.
    // Threshold index + 1 must exceed the current count to send.
    const thresholdIndex =
      (REMINDER_THRESHOLDS as readonly number[]).indexOf(threshold) + 1;
    if (c.reminderCount >= thresholdIndex) {
      result.skipped.push({
        id: c.id,
        number: c.number,
        reason: `reminder ${thresholdIndex} already sent`,
      });
      continue;
    }

    if (!c.contactEmail) {
      result.skipped.push({
        id: c.id,
        number: c.number,
        reason: "no contact email",
      });
      continue;
    }

    try {
      const invoice = await getInvoice(c.id);
      if (!invoice) {
        result.skipped.push({
          id: c.id,
          number: c.number,
          reason: "invoice fetch returned null",
        });
        continue;
      }

      const pdf = await renderPdfToBuffer(
        <InvoiceDocument invoice={invoice} />,
      );

      const subject =
        thresholdIndex === 1
          ? `Friendly reminder: invoice ${c.number}`
          : thresholdIndex === 2
            ? `Second reminder: invoice ${c.number} is ${days} days overdue`
            : `Final reminder: invoice ${c.number}`;

      const greeting = c.contactFirstName ? ` ${c.contactFirstName}` : "";
      const body = [
        `Hi${greeting},`,
        "",
        `Our records show that invoice ${c.number} (originally due on ${c.dueDate}) is currently ${days} days overdue.`,
        "",
        "If payment is already on its way, please ignore this email — otherwise, we'd appreciate it if you could process it at your earliest convenience.",
        "",
        "We've attached a fresh copy for your reference.",
        "",
        "Kind regards",
      ].join("\n");

      // Issuer email is used as the workspace-level reply-to fallback.
      const [ws] = await db
        .select({ replyTo: workspaces.issuerEmail })
        .from(workspaces)
        .where(eq(workspaces.id, invoice.workspaceId))
        .limit(1);

      await sendEmail({
        to: c.contactEmail,
        subject,
        text: body,
        replyTo: ws?.replyTo ?? undefined,
        attachments: [{ filename: `${c.number}.pdf`, content: pdf }],
      });

      await db
        .update(invoices)
        .set({
          lastRemindedAt: new Date(),
          reminderCount: thresholdIndex,
        })
        .where(eq(invoices.id, c.id));

      result.sent += 1;
    } catch (e) {
      result.errors.push({
        id: c.id,
        number: c.number,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}
