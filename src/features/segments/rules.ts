import "server-only";
import { and, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { contacts } from "@/lib/db/schema";
import type { SegmentRule } from "./schemas";

// Turns segment rules into a SQL predicate over `contacts`. Every rule is a
// correlated subquery on contacts.id so the whole segment stays one query —
// the audience for a campaign is computed, never stored.
//
// Subqueries repeat the workspace filter on purpose: the cron sender runs
// with the service role, where RLS isn't there to do it for us.

function days(value: string): SQL {
  // Postgres won't take a parameter inside an interval literal, so build it
  // from a bound numeric value instead of interpolating the string.
  return sql`(${Number(value)} * interval '1 day')`;
}

function likeValue(value: string): string {
  // Escape LIKE wildcards so a literal % or _ in the value can't widen it.
  return `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function dealsFor(stage: string): SQL {
  return sql`exists (
    select 1 from deals d
    where d.workspace_id = ${contacts.workspaceId}
      and d.deleted_at is null
      and d.stage = ${stage}::deal_stage
      and (d.contact_id = ${contacts.id}
           or (${contacts.companyId} is not null and d.company_id = ${contacts.companyId}))
  )`;
}

function paidInvoicesExist(): SQL {
  return sql`exists (
    select 1 from invoices i
    where i.workspace_id = ${contacts.workspaceId}
      and i.deleted_at is null
      and i.status = 'paid'
      and (i.contact_id = ${contacts.id}
           or (${contacts.companyId} is not null and i.company_id = ${contacts.companyId}))
  )`;
}

function campaignEngagement(column: "opened_at" | "clicked_at"): SQL {
  const col = sql.raw(column);
  return sql`exists (
    select 1 from campaign_recipients cr
    where cr.workspace_id = ${contacts.workspaceId}
      and cr.contact_id = ${contacts.id}
      and cr.${col} is not null
  )`;
}

function ruleCondition(rule: SegmentRule): SQL | undefined {
  const { field, op, value } = rule;

  switch (field) {
    case "tag": {
      const has = sql`exists (
        select 1 from tag_assignments ta
        where ta.workspace_id = ${contacts.workspaceId}
          and ta.entity = 'contact'
          and ta.entity_id = ${contacts.id}
          and ta.tag_id = ${value}::uuid
      )`;
      return op === "has" ? has : sql`not ${has}`;
    }

    case "industry": {
      const match =
        op === "contains"
          ? sql`c.industry ilike ${likeValue(value)}`
          : sql`lower(c.industry) = lower(${value})`;
      const exists = sql`exists (
        select 1 from companies c
        where c.id = ${contacts.companyId}
          and c.workspace_id = ${contacts.workspaceId}
          and ${match}
      )`;
      return op === "is_not" ? sql`not ${exists}` : exists;
    }

    case "country": {
      // The contact's own country wins; fall back to their company's.
      const country = sql`coalesce(${contacts.country}, (
        select c.country from companies c where c.id = ${contacts.companyId}
      ))`;
      return op === "is_not"
        ? sql`${country} is distinct from upper(${value})`
        : sql`${country} = upper(${value})`;
    }

    case "city":
      return op === "contains"
        ? sql`${contacts.city} ilike ${likeValue(value)}`
        : sql`lower(${contacts.city}) = lower(${value})`;

    case "job_title":
      return sql`(coalesce(${contacts.title}, '') ilike ${likeValue(value)}
                 or coalesce(${contacts.role}, '') ilike ${likeValue(value)})`;

    case "deal_stage": {
      const has = dealsFor(value);
      return op === "has" ? has : sql`not ${has}`;
    }

    case "is_customer":
      return value === "true" ? paidInvoicesExist() : sql`not ${paidInvoicesExist()}`;

    case "revenue_min": {
      const cents = Math.round(Number(value) * 100);
      return sql`(
        select coalesce(sum(i.total_cents), 0) from invoices i
        where i.workspace_id = ${contacts.workspaceId}
          and i.deleted_at is null
          and i.status = 'paid'
          and (i.contact_id = ${contacts.id}
               or (${contacts.companyId} is not null and i.company_id = ${contacts.companyId}))
      ) >= ${cents}`;
    }

    case "created_within_days":
      return sql`${contacts.createdAt} >= now() - ${days(value)}`;

    case "inactive_days":
      return sql`not exists (
        select 1 from email_messages m
        where m.workspace_id = ${contacts.workspaceId}
          and m.contact_id = ${contacts.id}
          and m.sent_at >= now() - ${days(value)}
      )`;

    case "opened_campaign": {
      const opened = campaignEngagement("opened_at");
      return value === "true" ? opened : sql`not ${opened}`;
    }

    case "clicked_campaign": {
      const clicked = campaignEngagement("clicked_at");
      return value === "true" ? clicked : sql`not ${clicked}`;
    }

    default:
      return undefined;
  }
}

/**
 * Combines the rules into one predicate. An empty rule set matches every
 * contact — the caller always adds the base filters (workspace, not
 * deleted, has an email) on top.
 */
export function buildSegmentCondition(
  match: "all" | "any",
  rules: SegmentRule[],
): SQL | undefined {
  const conditions = rules
    .map(ruleCondition)
    .filter((c): c is SQL => c !== undefined);
  if (conditions.length === 0) return undefined;
  return match === "any" ? or(...conditions) : and(...conditions);
}

/**
 * Base filters every audience query shares: a live contact with an address
 * we're allowed to mail.
 */
export function mailableContactCondition(workspaceId: string): SQL {
  return and(
    sql`${contacts.workspaceId} = ${workspaceId}::uuid`,
    isNull(contacts.deletedAt),
    isNotNull(contacts.email),
    sql`${contacts.email} <> ''`,
    isNull(contacts.marketingOptOutAt),
  ) as SQL;
}
