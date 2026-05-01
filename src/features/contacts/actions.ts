"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { contacts } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  contactFormSchema,
  type ContactFormValues,
  idSchema,
  updateContactSchema,
} from "./schemas";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

const normCountry = (v: string) => {
  const upper = v.trim().toUpperCase();
  return upper.length === 2 ? upper : null;
};

function toRow(input: ContactFormValues) {
  return {
    firstName: input.firstName.trim(),
    lastName: orNull(input.lastName),
    email: orNull(input.email),
    phone: orNull(input.phone),
    role: orNull(input.role),
    companyId: orNull(input.companyId),
    country: normCountry(input.country),
    city: orNull(input.city),
    postalCode: orNull(input.postalCode),
    addressLine1: orNull(input.addressLine1),
    addressLine2: orNull(input.addressLine2),
    customFields: input.customFields ?? {},
  };
}

const fullName = (input: ContactFormValues) =>
  [input.firstName, input.lastName].filter((s) => s && s.trim()).join(" ").trim();

export const createContactAction = workspaceActionClient
  .inputSchema(contactFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(contacts)
      .values({ ...toRow(parsedInput), workspaceId: ctx.workspaceId })
      .returning({ id: contacts.id });

    if (!row) throw new ActionError("Failed to create contact");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "contact",
      objectId: row.id,
      metadata: { name: fullName(parsedInput) },
    });

    revalidatePath("/contacts");
    return { id: row.id };
  });

export const updateContactAction = workspaceActionClient
  .inputSchema(updateContactSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [row] = await ctx.db
      .update(contacts)
      .set(toRow(rest))
      .where(
        and(
          eq(contacts.id, id),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .returning({ id: contacts.id });

    if (!row) throw new ActionError("Contact not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "contact",
      objectId: row.id,
      metadata: { name: fullName(rest) },
    });

    revalidatePath("/contacts");
    revalidatePath(`/contacts/${row.id}`);
    return { id: row.id };
  });

export const softDeleteContactAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(contacts)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(contacts.id, parsedInput.id),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .returning({ id: contacts.id });

    if (!row) throw new ActionError("Contact not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "contact",
      objectId: row.id,
    });

    revalidatePath("/contacts");
    return { id: row.id };
  });

export const bulkSoftDeleteContactsAction = workspaceActionClient
  .inputSchema(z.object({ ids: z.array(z.uuid()).min(1).max(500) }))
  .action(async ({ parsedInput, ctx }) => {
    const updated = await ctx.db
      .update(contacts)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(contacts.id, parsedInput.ids),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .returning({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
      });

    for (const row of updated) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "deleted",
        objectType: "contact",
        objectId: row.id,
        metadata: {
          name: [row.firstName, row.lastName].filter(Boolean).join(" "),
          bulk: true,
        },
      });
    }

    revalidatePath("/contacts");
    return { count: updated.length };
  });

// --- Apollo enrichment ---------------------------------------------------

export const enrichContactAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { enrichPerson, isApolloConfigured } = await import("@/lib/apollo");
    const { companies: companiesTable } = await import("@/lib/db/schema");

    if (!isApolloConfigured()) {
      throw new ActionError(
        "Apollo is not configured. Set APOLLO_API_KEY in .env.local.",
      );
    }

    const [existing] = await ctx.db
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.id, parsedInput.id),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Contact not found");

    let domain: string | undefined;
    if (existing.companyId) {
      const [company] = await ctx.db
        .select({ website: companiesTable.website })
        .from(companiesTable)
        .where(eq(companiesTable.id, existing.companyId))
        .limit(1);
      if (company?.website) domain = company.website;
    }

    const result = await enrichPerson({
      email: existing.email ?? undefined,
      firstName: existing.firstName,
      lastName: existing.lastName ?? undefined,
      domain,
    });

    if (!result.ok) {
      throw new ActionError(result.message);
    }

    const updates: Record<string, unknown> = { enrichedAt: new Date() };
    const filled: string[] = [];
    const fill = (key: string, current: unknown, next: unknown) => {
      if (next !== null && next !== undefined && next !== "" && !current) {
        updates[key] = next;
        filled.push(key);
      }
    };

    fill("email", existing.email, result.email);
    fill("title", existing.title, result.title);
    fill("linkedinUrl", existing.linkedinUrl, result.linkedinUrl);
    fill("city", existing.city, result.city);
    fill("country", existing.country, result.country?.slice(0, 2)?.toUpperCase());

    await ctx.db
      .update(contacts)
      .set(updates)
      .where(eq(contacts.id, parsedInput.id));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "contact",
      objectId: parsedInput.id,
      metadata: {
        name: [existing.firstName, existing.lastName].filter(Boolean).join(" "),
        enriched: true,
        filled,
      },
    });

    revalidatePath("/contacts");
    revalidatePath(`/contacts/${parsedInput.id}`);
    return { filled };
  });
