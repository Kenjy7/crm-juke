"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { invoices, workspaces } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { getInvoice } from "@/features/invoices/queries";
import {
  isStorecoveConfigured,
  submitInvoiceToStorecove,
} from "./storecove";
import { buildInvoiceUbl, deriveCustomerEndpoint } from "./ubl";

const idSchema = z.object({ id: z.uuid() });

export const sendPeppolAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (!isStorecoveConfigured()) {
      throw new ActionError(
        "Storecove is not configured. Set STORECOVE_API_TOKEN in env.",
      );
    }

    const [ws] = await ctx.db
      .select({
        peppolEnabled: workspaces.peppolEnabled,
        peppolEndpointId: workspaces.peppolEndpointId,
        peppolEndpointScheme: workspaces.peppolEndpointScheme,
      })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    if (!ws) throw new ActionError("Workspace not found");
    if (!ws.peppolEnabled) {
      throw new ActionError(
        "Peppol is disabled for this workspace. Enable it in settings first.",
      );
    }
    if (!ws.peppolEndpointId) {
      throw new ActionError(
        "Workspace Peppol legal entity ID is not configured.",
      );
    }

    const invoice = await getInvoice(parsedInput.id);
    if (!invoice) throw new ActionError("Invoice not found");
    if (invoice.status === "draft") {
      throw new ActionError("Mark the invoice as sent before dispatching it.");
    }
    if (invoice.peppolStatus === "sent" || invoice.peppolStatus === "delivered") {
      throw new ActionError("This invoice has already been sent via Peppol.");
    }

    const built = buildInvoiceUbl(invoice);
    if (!built.ok) {
      throw new ActionError(`UBL validation: ${built.errors.join("; ")}`);
    }

    const customer = deriveCustomerEndpoint({
      vatNumber: invoice.company?.vatNumber ?? null,
      country: invoice.company?.country ?? null,
    });
    if (!customer) {
      throw new ActionError(
        "Cannot derive customer Peppol endpoint (need VAT + country).",
      );
    }

    let result: { guid: string };
    try {
      result = await submitInvoiceToStorecove({
        legalEntityId: ws.peppolEndpointId,
        ublXml: built.xml,
        receiver: {
          scheme: customer.endpointScheme,
          identifier: customer.endpointId,
        },
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Send failed";
      await ctx.db
        .update(invoices)
        .set({
          peppolStatus: "failed",
          peppolError: message.slice(0, 500),
        })
        .where(
          and(
            eq(invoices.id, invoice.id),
            eq(invoices.workspaceId, ctx.workspaceId),
            isNull(invoices.deletedAt),
          ),
        );
      revalidatePath(`/invoices/${invoice.id}`);
      throw new ActionError(message);
    }

    await ctx.db
      .update(invoices)
      .set({
        peppolStatus: "sent",
        peppolMessageId: result.guid,
        peppolSentAt: new Date(),
        peppolError: null,
      })
      .where(
        and(
          eq(invoices.id, invoice.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "invoice",
      objectId: invoice.id,
      metadata: {
        number: invoice.number,
        peppol: "sent",
        guid: result.guid,
      },
    });

    revalidatePath(`/invoices/${invoice.id}`);
    return { id: invoice.id, guid: result.guid };
  });
