import { eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "@/lib/db/schema";
import {
  companies,
  contacts,
  deals,
  notes,
  pipelineStages,
  pipelines,
  tasks,
  workspaceMembers,
  workspaces,
} from "@/lib/db/schema";
import {
  SAMPLE_COMPANIES,
  SAMPLE_CONTACTS,
  SAMPLE_DEALS,
  SAMPLE_NOTES,
  SAMPLE_TASKS,
} from "./sample-data";

export interface DemoResetReport {
  userId: string;
  workspaceId: string;
  companies: number;
  contacts: number;
  deals: number;
}

// Any drizzle Postgres database or transaction (postgres-js in the app,
// PGlite in tests).
export type DemoDb = PgDatabase<PgQueryResultHKT, typeof schema>;

export const DEMO_WORKSPACE_NAME = "Demo workspace";

function isoDate(offsetDays: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

/**
 * Delete every workspace the demo user belongs to and build one fresh
 * workspace with sample data. Call inside a transaction.
 */
export async function rebuildDemoWorkspace(
  tx: DemoDb,
  userId: string,
): Promise<DemoResetReport> {
  const owned = await tx
    .select({ id: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.userId, userId));
  if (owned.length > 0) {
    await tx.delete(workspaces).where(
      inArray(
        workspaces.id,
        owned.map((w) => w.id),
      ),
    );
  }

  // The on_workspace_created trigger seeds the default pipeline.
  const [ws] = await tx
    .insert(workspaces)
    .values({
      name: DEMO_WORKSPACE_NAME,
      issuerLegalName: "Demo Studio BV",
      issuerCity: "Leuven",
      issuerCountry: "BE",
    })
    .returning({ id: workspaces.id });
  await tx
    .insert(workspaceMembers)
    .values({ workspaceId: ws.id, userId, role: "owner" });

  const [pipeline] = await tx
    .select({ id: pipelines.id })
    .from(pipelines)
    .where(eq(pipelines.workspaceId, ws.id))
    .limit(1);
  const stages = await tx
    .select({ id: pipelineStages.id, name: pipelineStages.name })
    .from(pipelineStages)
    .where(eq(pipelineStages.pipelineId, pipeline.id));
  const stageId = (stage: string) =>
    stages.find((s) => s.name.toLowerCase() === stage)?.id ?? null;

  const companyRows = await tx
    .insert(companies)
    .values(
      SAMPLE_COMPANIES.map((c) => ({
        workspaceId: ws.id,
        name: c.name,
        industry: c.industry,
        website: `https://${c.website}`,
        city: c.city,
        country: "BE",
        employees: c.employees,
      })),
    )
    .returning({ id: companies.id });
  const companyId = (key: string) =>
    companyRows[SAMPLE_COMPANIES.findIndex((c) => c.key === key)].id;

  const contactRows = await tx
    .insert(contacts)
    .values(
      SAMPLE_CONTACTS.map((c) => {
        const site =
          SAMPLE_COMPANIES.find((co) => co.key === c.company)?.website ??
          "example.com";
        return {
          workspaceId: ws.id,
          firstName: c.firstName,
          lastName: c.lastName,
          title: c.title,
          email: `${c.firstName.toLowerCase()}@${site}`,
          companyId: companyId(c.company),
          leadStatus: c.leadStatus ?? null,
          leadSource: c.leadStatus ? "Website" : null,
        };
      }),
    )
    .returning({ id: contacts.id });

  const dealRows = await tx
    .insert(deals)
    .values(
      SAMPLE_DEALS.map((d) => {
        const closed = d.stage === "won" || d.stage === "lost";
        return {
          workspaceId: ws.id,
          title: d.title,
          valueCents: BigInt(d.value * 100),
          stage: d.stage,
          pipelineId: pipeline.id,
          stageId: stageId(d.stage),
          ownerId: userId,
          companyId: companyId(d.company),
          contactId: contactRows[d.contactIndex].id,
          expectedCloseDate: isoDate(d.closeInDays),
          closedAt: closed ? daysAgo(-d.closeInDays) : null,
        };
      }),
    )
    .returning({ id: deals.id });

  await tx.insert(tasks).values(
    SAMPLE_TASKS.map((t) => ({
      workspaceId: ws.id,
      title: t.title,
      dueDate: isoDate(t.dueInDays),
      dealId: dealRows[t.dealIndex].id,
      assigneeId: userId,
    })),
  );
  await tx.insert(notes).values(
    SAMPLE_NOTES.map((n) => ({
      workspaceId: ws.id,
      content: n.content,
      kind: n.kind,
      occurredAt: daysAgo(n.daysAgo),
      dealId: dealRows[n.dealIndex].id,
      createdById: userId,
    })),
  );

  return {
    userId,
    workspaceId: ws.id,
    companies: companyRows.length,
    contacts: contactRows.length,
    deals: dealRows.length,
  };
}
