"use server";

import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { companies, contacts } from "@/lib/db/schema";
import { LEAD_STATUSES, type LeadStatus } from "@/features/leads/schemas";
import { workspaceActionClient } from "@/lib/safe-action";
import {
  companyImportSchema,
  contactImportSchema,
  type ImportResult,
  type ImportRow,
} from "./schemas";

// Fuzzy column name matching — looks at lowercase + alpha-only.
function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickField(row: ImportRow, candidates: string[]): string {
  const normalised = new Map<string, string>();
  for (const [k, v] of Object.entries(row)) {
    normalised.set(normalizeKey(k), v);
  }
  for (const cand of candidates) {
    const v = normalised.get(normalizeKey(cand));
    if (v && v.trim() !== "") return v.trim();
  }
  return "";
}

function orNull(s: string): string | null {
  return s.trim() === "" ? null : s.trim();
}

// Accepts the enum value or its label in any case ("New", "qualified").
function parseLeadStatus(s: string): LeadStatus {
  const v = s.trim().toLowerCase();
  return (LEAD_STATUSES as readonly string[]).includes(v)
    ? (v as LeadStatus)
    : "new";
}

function parseCountryCode(s: string): string | null {
  const v = s.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(v) ? v : null;
}

export const importCompaniesAction = workspaceActionClient
  .inputSchema(companyImportSchema)
  .action(async ({ parsedInput, ctx }): Promise<ImportResult> => {
    const errors: ImportResult["errors"] = [];
    let inserted = 0;
    let skipped = 0;

    for (let i = 0; i < parsedInput.rows.length; i++) {
      const row = parsedInput.rows[i];
      const name = pickField(row, ["name", "company", "company_name"]);
      if (!name) {
        skipped++;
        errors.push({ row: i + 2, reason: "Missing name" });
        continue;
      }

      try {
        const inserted_row = await ctx.db
          .insert(companies)
          .values({
            workspaceId: ctx.workspaceId,
            name,
            industry: orNull(pickField(row, ["industry"])),
            website: orNull(pickField(row, ["website", "url"])),
            email: orNull(pickField(row, ["email", "e-mail", "mail"])),
            phone: orNull(pickField(row, ["phone", "telephone", "tel"])),
            linkedinUrl: orNull(pickField(row, ["linkedin_url", "linkedin"])),
            vatNumber: orNull(pickField(row, ["vat_number", "vat", "btw"])),
            addressLine1: orNull(
              pickField(row, ["address_line1", "address", "street"]),
            ),
            addressLine2: orNull(pickField(row, ["address_line2"])),
            postalCode: orNull(
              pickField(row, ["postal_code", "zip", "postcode"]),
            ),
            city: orNull(pickField(row, ["city"])),
            country: parseCountryCode(pickField(row, ["country"])),
            notes: orNull(pickField(row, ["notes", "description"])),
          })
          .returning({ id: companies.id, name: companies.name });

        if (inserted_row[0]) {
          inserted++;
          await logActivity(ctx.db, {
            workspaceId: ctx.workspaceId,
            actorId: ctx.userId,
            verb: "created",
            objectType: "company",
            objectId: inserted_row[0].id,
            metadata: { name: inserted_row[0].name, source: "csv_import" },
          });
        }
      } catch (e) {
        skipped++;
        errors.push({
          row: i + 2,
          reason: e instanceof Error ? e.message : "Insert failed",
        });
      }
    }

    revalidatePath("/companies");
    return { inserted, skipped, errors };
  });

export const importContactsAction = workspaceActionClient
  .inputSchema(contactImportSchema)
  .action(async ({ parsedInput, ctx }): Promise<ImportResult> => {
    const errors: ImportResult["errors"] = [];
    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const asLeads = parsedInput.asLeads === true;

    // Lead imports match on email so a lead list overlapping existing
    // contacts doesn't create duplicates.
    const contactByEmail = new Map<
      string,
      { id: string; leadStatus: LeadStatus | null }
    >();
    if (asLeads) {
      const existing = await ctx.db
        .select({
          id: contacts.id,
          email: contacts.email,
          leadStatus: contacts.leadStatus,
        })
        .from(contacts)
        .where(
          and(
            eq(contacts.workspaceId, ctx.workspaceId),
            isNull(contacts.deletedAt),
            isNotNull(contacts.email),
          ),
        );
      for (const c of existing) {
        if (c.email) contactByEmail.set(c.email.toLowerCase(), c);
      }
    }

    // Pre-fetch existing companies for name → id lookup.
    const existingCompanies = await ctx.db
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(
        and(
          eq(companies.workspaceId, ctx.workspaceId),
          isNull(companies.deletedAt),
        ),
      );
    const companyByName = new Map<string, string>();
    for (const c of existingCompanies) {
      companyByName.set(c.name.toLowerCase(), c.id);
    }

    for (let i = 0; i < parsedInput.rows.length; i++) {
      const row = parsedInput.rows[i];
      const firstName = pickField(row, [
        "first_name",
        "firstname",
        "given_name",
      ]);
      const lastName = pickField(row, [
        "last_name",
        "lastname",
        "surname",
        "family_name",
      ]);
      const fullName = pickField(row, ["name", "full_name"]);

      let first = firstName;
      let last = lastName;
      if (!first && fullName) {
        const parts = fullName.trim().split(/\s+/);
        first = parts[0];
        last = parts.slice(1).join(" ");
      }

      if (!first) {
        skipped++;
        errors.push({ row: i + 2, reason: "Missing first name" });
        continue;
      }

      const companyName = pickField(row, [
        "company",
        "company_name",
        "organisation",
      ]);
      let companyId =
        companyName && companyByName.get(companyName.toLowerCase())
          ? companyByName.get(companyName.toLowerCase())!
          : null;

      const email = orNull(pickField(row, ["email", "e_mail"]))?.toLowerCase() ?? null;
      const leadStatus = asLeads
        ? parseLeadStatus(pickField(row, ["lead_status", "status"]))
        : null;
      const leadSource = asLeads
        ? (orNull(pickField(row, ["lead_source", "source"])) ?? "CSV import")
        : null;

      try {
        const existing = email ? contactByEmail.get(email) : undefined;
        if (asLeads && existing) {
          // Already a lead: leave its status alone, it may have moved on.
          if (existing.leadStatus) {
            skipped++;
            errors.push({ row: i + 2, reason: `${email} is already a lead` });
            continue;
          }
          await ctx.db
            .update(contacts)
            .set({ leadStatus, leadSource, leadStatusChangedAt: new Date() })
            .where(eq(contacts.id, existing.id));
          existing.leadStatus = leadStatus;
          updated++;
          continue;
        }

        // Lead lists usually name companies that aren't in the CRM yet.
        if (asLeads && companyName && !companyId) {
          const [created] = await ctx.db
            .insert(companies)
            .values({ workspaceId: ctx.workspaceId, name: companyName })
            .returning({ id: companies.id });
          if (created) {
            companyId = created.id;
            companyByName.set(companyName.toLowerCase(), created.id);
          }
        }

        const inserted_row = await ctx.db
          .insert(contacts)
          .values({
            workspaceId: ctx.workspaceId,
            firstName: first,
            lastName: orNull(last),
            email,
            phone: orNull(pickField(row, ["phone", "telephone", "mobile"])),
            role: orNull(pickField(row, ["role", "title", "position"])),
            linkedinUrl: orNull(pickField(row, ["linkedin_url", "linkedin"])),
            companyId,
            addressLine1: orNull(pickField(row, ["address_line1", "address"])),
            addressLine2: orNull(pickField(row, ["address_line2"])),
            postalCode: orNull(pickField(row, ["postal_code", "zip"])),
            city: orNull(pickField(row, ["city"])),
            country: parseCountryCode(pickField(row, ["country"])),
            leadStatus,
            leadSource,
            leadStatusChangedAt: leadStatus ? new Date() : null,
          })
          .returning({ id: contacts.id, firstName: contacts.firstName });

        if (inserted_row[0]) {
          inserted++;
          await logActivity(ctx.db, {
            workspaceId: ctx.workspaceId,
            actorId: ctx.userId,
            verb: "created",
            objectType: "contact",
            objectId: inserted_row[0].id,
            metadata: {
              name: [inserted_row[0].firstName, last].filter(Boolean).join(" "),
              source: "csv_import",
              ...(leadStatus ? { lead: true, status: leadStatus } : {}),
            },
          });
          if (email) contactByEmail.set(email, { id: inserted_row[0].id, leadStatus });
        }
      } catch (e) {
        skipped++;
        errors.push({
          row: i + 2,
          reason: e instanceof Error ? e.message : "Insert failed",
        });
      }
    }

    revalidatePath("/contacts");
    if (asLeads) revalidatePath("/leads");
    return { inserted, updated, skipped, errors };
  });
