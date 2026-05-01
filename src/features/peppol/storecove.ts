import "server-only";
import { env } from "@/env";

// Thin Storecove client. Storecove is a Peppol access point with a
// JSON-over-HTTPS API; we send the UBL document as a base64 attachment
// and let them route it to the receiver's AP.
//
// Docs: https://www.storecove.com/docs/

export function isStorecoveConfigured(): boolean {
  return Boolean(env.STORECOVE_API_TOKEN);
}

const DEFAULT_BASE = "https://api.storecove.com/api/v2";

function apiBase(): string {
  return env.STORECOVE_API_BASE ?? DEFAULT_BASE;
}

export type StorecoveSubmitInput = {
  legalEntityId: string;
  ublXml: string;
  receiver: { scheme: string; identifier: string };
};

export type StorecoveSubmitResult = {
  guid: string;
  raw: unknown;
};

export async function submitInvoiceToStorecove(
  input: StorecoveSubmitInput,
): Promise<StorecoveSubmitResult> {
  if (!env.STORECOVE_API_TOKEN) {
    throw new Error("STORECOVE_API_TOKEN is not set");
  }

  const body = {
    legalEntityId: Number(input.legalEntityId),
    receiverIdentifier: {
      scheme: input.receiver.scheme,
      identifier: input.receiver.identifier,
    },
    document: {
      documentType: "invoice",
      rawDocumentData: {
        document: Buffer.from(input.ublXml, "utf8").toString("base64"),
        parse: true,
        parseStrategy: "ubl",
      },
    },
  };

  const res = await fetch(`${apiBase()}/document_submissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.STORECOVE_API_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Storecove submission failed (${res.status}): ${text}`);
  }

  const data = (await res.json()) as { guid?: string };
  if (!data.guid) {
    throw new Error("Storecove returned no guid");
  }
  return { guid: data.guid, raw: data };
}
