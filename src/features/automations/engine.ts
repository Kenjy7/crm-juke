import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  automationRuns,
  automations,
  deals,
  notifications,
  tasks,
  workspaceMembers,
} from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { dispatchWebhook } from "@/features/webhooks/dispatch";
import type { AutomationTrigger } from "./schemas";

// Maps internal automation triggers to the public webhook event name. Not
// every trigger maps cleanly (e.g. task_overdue) so this is a partial map.
const TRIGGER_TO_WEBHOOK_EVENT: Partial<Record<AutomationTrigger, string>> = {
  deal_stage_changed: "deal.stage_changed",
  deal_created: "deal.created",
  deal_won: "deal.won",
  deal_lost: "deal.lost",
  invoice_paid: "invoice.paid",
  contact_created: "contact.created",
};

// Context passed to actions. Each trigger fills the fields that make
// sense; templates can reference them via {{var}} syntax.
export type TriggerContext = {
  workspaceId: string;
  triggeredObjectType: "deal" | "invoice" | "contact" | "task";
  triggeredObjectId: string;
  // Convenient fields for templates.
  vars: Record<string, string>;
  // Used by some actions to tag the related record.
  dealId?: string | null;
  contactId?: string | null;
  companyId?: string | null;
  invoiceId?: string | null;
};

function applyTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, key) => {
    return vars[key] ?? "";
  });
}

type ActionStep = { type: string; config: Record<string, unknown> };

async function executeAction(
  step: ActionStep,
  ctx: TriggerContext,
): Promise<{ ok: boolean; message?: string }> {
  try {
    switch (step.type) {
      case "create_task": {
        const cfg = step.config as {
          titleTemplate?: string;
          description?: string;
          dueInDays?: number;
        };
        const title = applyTemplate(cfg.titleTemplate ?? "", ctx.vars).slice(
          0,
          200,
        );
        if (!title) return { ok: false, message: "Empty task title" };
        const due = new Date();
        due.setDate(due.getDate() + (cfg.dueInDays ?? 0));
        const dueIso = due.toISOString().slice(0, 10);

        // tasks_one_relation requires exactly one of contactId/companyId/dealId.
        const relation =
          ctx.dealId
            ? { dealId: ctx.dealId, contactId: null, companyId: null }
            : ctx.contactId
              ? { dealId: null, contactId: ctx.contactId, companyId: null }
              : ctx.companyId
                ? { dealId: null, contactId: null, companyId: ctx.companyId }
                : null;

        if (!relation) {
          return { ok: false, message: "No related entity for task" };
        }

        await db.insert(tasks).values({
          workspaceId: ctx.workspaceId,
          title,
          description:
            cfg.description && cfg.description.length > 0
              ? applyTemplate(cfg.description, ctx.vars)
              : null,
          dueDate: dueIso,
          ...relation,
        });
        return { ok: true };
      }

      case "send_notification": {
        const cfg = step.config as {
          titleTemplate?: string;
          bodyTemplate?: string;
        };
        const title = applyTemplate(cfg.titleTemplate ?? "", ctx.vars).slice(
          0,
          200,
        );
        const body = cfg.bodyTemplate
          ? applyTemplate(cfg.bodyTemplate, ctx.vars).slice(0, 1000)
          : null;
        if (!title) return { ok: false, message: "Empty notification title" };

        const members = await db
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(eq(workspaceMembers.workspaceId, ctx.workspaceId));

        if (members.length === 0) return { ok: true };

        const link =
          ctx.triggeredObjectType === "deal"
            ? `/deals/${ctx.triggeredObjectId}`
            : ctx.triggeredObjectType === "invoice"
              ? `/invoices/${ctx.triggeredObjectId}`
              : ctx.triggeredObjectType === "contact"
                ? `/contacts/${ctx.triggeredObjectId}`
                : `/tasks`;

        await db.insert(notifications).values(
          members.map((m) => ({
            workspaceId: ctx.workspaceId,
            userId: m.userId,
            type: "task_assigned" as const,
            title,
            body,
            link,
          })),
        );
        return { ok: true };
      }

      case "set_deal_close_reason": {
        if (!ctx.dealId) return { ok: false, message: "No deal in context" };
        const cfg = step.config as { reason?: string };
        if (!cfg.reason) return { ok: false, message: "Reason missing" };
        await db
          .update(deals)
          .set({ closeReason: cfg.reason })
          .where(
            and(
              eq(deals.id, ctx.dealId),
              eq(deals.workspaceId, ctx.workspaceId),
            ),
          );
        return { ok: true };
      }

      default:
        return { ok: false, message: `Unknown action: ${step.type}` };
    }
  } catch (e) {
    return {
      ok: false,
      message: e instanceof Error ? e.message : String(e),
    };
  }
}

// Trigger entrypoint. Called by hooks in actions / webhooks. Failures in
// individual automations are logged to automation_runs but don't propagate
// — we never want a workflow error to block the originating user action.
export async function fireTrigger(
  trigger: AutomationTrigger,
  ctx: TriggerContext,
  matchPredicate?: (config: Record<string, unknown>) => boolean,
): Promise<void> {
  // Fan-out to public webhooks first — they're independent of automations
  // and shouldn't be blocked by user-defined automation logic.
  const webhookEvent = TRIGGER_TO_WEBHOOK_EVENT[trigger];
  if (webhookEvent) {
    void dispatchWebhook(ctx.workspaceId, webhookEvent, {
      objectType: ctx.triggeredObjectType,
      objectId: ctx.triggeredObjectId,
      vars: ctx.vars,
    });
  }

  let candidates;
  try {
    candidates = await db
      .select()
      .from(automations)
      .where(
        and(
          eq(automations.workspaceId, ctx.workspaceId),
          eq(automations.trigger, trigger),
          eq(automations.enabled, true),
        ),
      );
  } catch (e) {
    console.error("[automations] failed to load", e);
    return;
  }

  for (const a of candidates) {
    if (matchPredicate && !matchPredicate(a.triggerConfig ?? {})) continue;

    const log: { type: string; ok: boolean; message?: string }[] = [];
    let allOk = true;
    for (const step of a.actions ?? []) {
      const result = await executeAction(step, ctx);
      log.push({ type: step.type, ...result });
      if (!result.ok) allOk = false;
    }

    try {
      await db.insert(automationRuns).values({
        workspaceId: ctx.workspaceId,
        automationId: a.id,
        triggeredObjectType: ctx.triggeredObjectType,
        triggeredObjectId: ctx.triggeredObjectId,
        status: allOk ? "success" : "partial",
        actionLog: log,
      });
      await db
        .update(automations)
        .set({
          lastRunAt: new Date(),
          runCount: (a.runCount ?? 0) + 1,
        })
        .where(eq(automations.id, a.id));

      await logActivity(db, {
        workspaceId: ctx.workspaceId,
        actorId: null,
        verb: "updated",
        objectType: ctx.triggeredObjectType === "task"
          ? "task"
          : ctx.triggeredObjectType,
        objectId: ctx.triggeredObjectId,
        metadata: {
          automation: a.name,
          status: allOk ? "success" : "partial",
        },
      });
    } catch (e) {
      console.error("[automations] failed to record run", e);
    }
  }
}
