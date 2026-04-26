"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { companies } from "@/lib/db/schema";
import {
  ActionError,
  authActionClient,
  workspaceActionClient,
} from "@/lib/safe-action";
import { viesLookup } from "@/lib/vies";
import {
  companyFormSchema,
  type CompanyFormValues,
  idSchema,
  updateCompanySchema,
} from "./schemas";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

const normalizeCountry = (v: string) => {
  const upper = v.trim().toUpperCase();
  return upper.length === 2 ? upper : null;
};

function toRow(input: CompanyFormValues) {
  return {
    name: input.name.trim(),
    website: orNull(input.website),
    industry: orNull(input.industry),
    vatNumber: orNull(input.vatNumber),
    country: normalizeCountry(input.country),
    city: orNull(input.city),
    postalCode: orNull(input.postalCode),
    addressLine1: orNull(input.addressLine1),
    addressLine2: orNull(input.addressLine2),
    notes: orNull(input.notes),
  };
}

export const createCompanyAction = workspaceActionClient
  .inputSchema(companyFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(companies)
      .values({ ...toRow(parsedInput), workspaceId: ctx.workspaceId })
      .returning({ id: companies.id });

    if (!row) throw new ActionError("Failed to create company");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "company",
      objectId: row.id,
      metadata: { name: parsedInput.name },
    });

    revalidatePath("/companies");
    return { id: row.id };
  });

export const updateCompanyAction = workspaceActionClient
  .inputSchema(updateCompanySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [row] = await ctx.db
      .update(companies)
      .set(toRow(rest))
      .where(
        and(
          eq(companies.id, id),
          eq(companies.workspaceId, ctx.workspaceId),
          isNull(companies.deletedAt),
        ),
      )
      .returning({ id: companies.id });

    if (!row) throw new ActionError("Company not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "company",
      objectId: row.id,
      metadata: { name: rest.name },
    });

    revalidatePath("/companies");
    revalidatePath(`/companies/${row.id}`);
    return { id: row.id };
  });

export const lookupVatAction = authActionClient
  .inputSchema(z.object({ vat: z.string().trim().min(4).max(20) }))
  .action(async ({ parsedInput }) => {
    const result = await viesLookup(parsedInput.vat);
    if (!result.ok) {
      const message =
        result.error === "invalid_format"
          ? "VAT number format looks invalid (need country code + digits)."
          : result.error === "timeout"
            ? "VIES service timed out. Try again in a moment."
            : "VIES service is unavailable. Try again later.";
      throw new ActionError(message);
    }
    return {
      valid: result.valid,
      countryCode: result.countryCode,
      vatNumber: result.vatNumber,
      name: result.name,
      address: result.address,
    };
  });

export const softDeleteCompanyAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(companies)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(companies.id, parsedInput.id),
          eq(companies.workspaceId, ctx.workspaceId),
          isNull(companies.deletedAt),
        ),
      )
      .returning({ id: companies.id });

    if (!row) throw new ActionError("Company not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "company",
      objectId: row.id,
    });

    revalidatePath("/companies");
    return { id: row.id };
  });

export const bulkSoftDeleteCompaniesAction = workspaceActionClient
  .inputSchema(z.object({ ids: z.array(z.uuid()).min(1).max(500) }))
  .action(async ({ parsedInput, ctx }) => {
    const updated = await ctx.db
      .update(companies)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(companies.id, parsedInput.ids),
          eq(companies.workspaceId, ctx.workspaceId),
          isNull(companies.deletedAt),
        ),
      )
      .returning({ id: companies.id, name: companies.name });

    for (const row of updated) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "deleted",
        objectType: "company",
        objectId: row.id,
        metadata: { name: row.name, bulk: true },
      });
    }

    revalidatePath("/companies");
    return { count: updated.length };
  });
