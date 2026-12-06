"use server";

import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { companies, contacts, deals, workspaces } from "@/lib/db/schema";
import {
  ActionError,
  adminActionClient,
  authActionClient,
  workspaceActionClient,
} from "@/lib/safe-action";
import {
  changePasswordSchema,
  issuerSettingsSchema,
  trashTargetSchema,
  updateEmailSchema,
  workspaceSettingsSchema,
} from "./schemas";
import { orNull } from "@/lib/form-helpers";
import { assertNotDemo } from "@/lib/demo-guard";

export const updateWorkspaceAction = workspaceActionClient
  .inputSchema(workspaceSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(workspaces)
      .set({ name: parsedInput.name.trim() })
      .where(eq(workspaces.id, ctx.workspaceId))
      .returning({ id: workspaces.id });

    if (!row) throw new ActionError("Workspace not found");

    revalidatePath("/", "layout");
    return { id: row.id };
  });

export const updateIssuerAction = workspaceActionClient
  .inputSchema(issuerSettingsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(workspaces)
      .set({
        issuerLegalName: orNull(parsedInput.issuerLegalName),
        issuerVatNumber: orNull(parsedInput.issuerVatNumber),
        issuerEmail: orNull(parsedInput.issuerEmail),
        issuerPhone: orNull(parsedInput.issuerPhone),
        issuerWebsite: orNull(parsedInput.issuerWebsite),
        issuerAddressLine1: orNull(parsedInput.issuerAddressLine1),
        issuerAddressLine2: orNull(parsedInput.issuerAddressLine2),
        issuerPostalCode: orNull(parsedInput.issuerPostalCode),
        issuerCity: orNull(parsedInput.issuerCity),
        issuerCountry:
          parsedInput.issuerCountry.trim() === ""
            ? null
            : parsedInput.issuerCountry.toUpperCase(),
        issuerIban: orNull(parsedInput.issuerIban),
        issuerBic: orNull(parsedInput.issuerBic),
        defaultCurrency: parsedInput.defaultCurrency,
        defaultVatRate: Number(
          parsedInput.defaultVatRate.replace(",", "."),
        ).toFixed(2),
        quoteFooterNote: orNull(parsedInput.quoteFooterNote),
        peppolEnabled: parsedInput.peppolEnabled,
        peppolEndpointId: orNull(parsedInput.peppolEndpointId),
        peppolEndpointScheme: orNull(parsedInput.peppolEndpointScheme),
      })
      .where(eq(workspaces.id, ctx.workspaceId))
      .returning({ id: workspaces.id });

    if (!row) throw new ActionError("Workspace not found");

    revalidatePath("/settings/issuer");
    revalidatePath("/quotes");
    return { id: row.id };
  });

export const updateEmailAction = authActionClient
  .inputSchema(updateEmailSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    const { error } = await ctx.supabase.auth.updateUser({
      email: parsedInput.email,
    });
    if (error) throw new ActionError(error.message);
    return { ok: true };
  });

export const changePasswordAction = authActionClient
  .inputSchema(changePasswordSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    const { error } = await ctx.supabase.auth.updateUser({
      password: parsedInput.password,
    });
    if (error) throw new ActionError(error.message);
    return { ok: true };
  });

export const restoreFromTrashAction = workspaceActionClient
  .inputSchema(trashTargetSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.type === "company") {
      const [row] = await ctx.db
        .update(companies)
        .set({ deletedAt: null })
        .where(
          and(
            eq(companies.id, parsedInput.id),
            eq(companies.workspaceId, ctx.workspaceId),
            isNotNull(companies.deletedAt),
          ),
        )
        .returning({ id: companies.id, name: companies.name });
      if (!row) throw new ActionError("Company not found in trash");
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "restored",
        objectType: "company",
        objectId: row.id,
        metadata: { name: row.name },
      });
    } else if (parsedInput.type === "contact") {
      const [row] = await ctx.db
        .update(contacts)
        .set({ deletedAt: null })
        .where(
          and(
            eq(contacts.id, parsedInput.id),
            eq(contacts.workspaceId, ctx.workspaceId),
            isNotNull(contacts.deletedAt),
          ),
        )
        .returning({
          id: contacts.id,
          firstName: contacts.firstName,
          lastName: contacts.lastName,
        });
      if (!row) throw new ActionError("Contact not found in trash");
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "restored",
        objectType: "contact",
        objectId: row.id,
        metadata: {
          name: [row.firstName, row.lastName].filter(Boolean).join(" "),
        },
      });
    } else {
      const [row] = await ctx.db
        .update(deals)
        .set({ deletedAt: null })
        .where(
          and(
            eq(deals.id, parsedInput.id),
            eq(deals.workspaceId, ctx.workspaceId),
            isNotNull(deals.deletedAt),
          ),
        )
        .returning({ id: deals.id, title: deals.title });
      if (!row) throw new ActionError("Deal not found in trash");
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "restored",
        objectType: "deal",
        objectId: row.id,
        metadata: { title: row.title },
      });
    }

    revalidatePath("/settings/trash");
    revalidatePath(`/${parsedInput.type === "company" ? "companies" : parsedInput.type === "contact" ? "contacts" : "deals"}`);
    return { ok: true };
  });

export const purgeFromTrashAction = adminActionClient
  .inputSchema(trashTargetSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.type === "company") {
      const [row] = await ctx.db
        .delete(companies)
        .where(
          and(
            eq(companies.id, parsedInput.id),
            eq(companies.workspaceId, ctx.workspaceId),
            isNotNull(companies.deletedAt),
          ),
        )
        .returning({ id: companies.id });
      if (!row) throw new ActionError("Company not found in trash");
    } else if (parsedInput.type === "contact") {
      const [row] = await ctx.db
        .delete(contacts)
        .where(
          and(
            eq(contacts.id, parsedInput.id),
            eq(contacts.workspaceId, ctx.workspaceId),
            isNotNull(contacts.deletedAt),
          ),
        )
        .returning({ id: contacts.id });
      if (!row) throw new ActionError("Contact not found in trash");
    } else {
      const [row] = await ctx.db
        .delete(deals)
        .where(
          and(
            eq(deals.id, parsedInput.id),
            eq(deals.workspaceId, ctx.workspaceId),
            isNotNull(deals.deletedAt),
          ),
        )
        .returning({ id: deals.id });
      if (!row) throw new ActionError("Deal not found in trash");
    }

    revalidatePath("/settings/trash");
    return { ok: true };
  });
