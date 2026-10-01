import "server-only";
import { createHmac } from "node:crypto";
import { env } from "@/env";

// Campaign bodies are written as plain text with {{merge_field}}
// placeholders. This module turns one into the HTML that actually goes out:
// paragraphs, clickable links (optionally through the click tracker), an
// unsubscribe footer, and the open pixel.

export type RecipientContext = {
  recipientId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  companyName: string | null;
  unsubscribeToken: string;
};

const URL_PATTERN = /https?:\/\/[^\s<>"')]+/g;

export function mergeVars(contact: RecipientContext): Record<string, string> {
  const full = [contact.firstName, contact.lastName]
    .filter(Boolean)
    .join(" ")
    .trim();
  return {
    first_name: contact.firstName,
    last_name: contact.lastName ?? "",
    full_name: full,
    company: contact.companyName ?? "",
    email: contact.email,
  };
}

/** Replaces {{key}} with its value; unknown keys are left untouched. */
export function applyMergeFields(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = vars[key.toLowerCase()];
    return value === undefined ? match : value;
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function unsubscribeUrl(token: string, recipientId?: string): string {
  const url = new URL(`/u/${token}`, env.NEXT_PUBLIC_APP_URL);
  if (recipientId) url.searchParams.set("r", recipientId);
  return url.toString();
}

export function trackingPixelUrl(recipientId: string): string {
  return new URL(`/api/m/o/${recipientId}`, env.NEXT_PUBLIC_APP_URL).toString();
}

// Click links are signed so /api/m/c can't be used as an open redirect.
// The key is derived from an existing server secret (domain-separated).
function clickSigningKey(): string | null {
  const base = env.MAIL_TOKEN_KEY ?? env.SUPABASE_SECRET_KEY ?? env.CRON_SECRET;
  return base ? `click-tracking:${base}` : null;
}

export function signClick(recipientId: string, target: string): string | null {
  const key = clickSigningKey();
  if (!key) return null;
  return createHmac("sha256", key)
    .update(`${recipientId}\n${target}`)
    .digest("base64url")
    .slice(0, 32);
}

export function clickUrl(recipientId: string, target: string): string {
  const url = new URL(`/api/m/c/${recipientId}`, env.NEXT_PUBLIC_APP_URL);
  url.searchParams.set("u", target);
  const sig = signClick(recipientId, target);
  if (sig) url.searchParams.set("s", sig);
  return url.toString();
}

/**
 * Body text → HTML. Blank lines become paragraphs, single newlines become
 * <br>, bare URLs become links. Everything is escaped first, so a body can
 * never inject markup.
 */
function bodyToHtml(
  text: string,
  options: { recipientId: string; trackClicks: boolean },
): string {
  return text
    .split(/\n{2,}/)
    .map((block) => {
      const withLinks = escapeHtml(block).replace(URL_PATTERN, (raw) => {
        // Escaping turned & into &amp; — undo it for the actual href.
        const target = raw.replace(/&amp;/g, "&");
        const href = options.trackClicks
          ? clickUrl(options.recipientId, target)
          : target;
        return `<a href="${escapeHtml(href)}" style="color:#0c6b50">${raw}</a>`;
      });
      return `<p style="margin:0 0 16px">${withLinks.replace(/\n/g, "<br>")}</p>`;
    })
    .join("\n");
}

export type RenderedEmail = { html: string; text: string };

export function renderCampaignEmail(input: {
  body: string;
  recipient: RecipientContext;
  trackOpens: boolean;
  trackClicks: boolean;
  senderName: string;
}): RenderedEmail {
  const vars = mergeVars(input.recipient);
  const merged = applyMergeFields(input.body, vars);
  const unsubscribe = unsubscribeUrl(
    input.recipient.unsubscribeToken,
    input.recipient.recipientId,
  );

  const pixel = input.trackOpens
    ? `<img src="${escapeHtml(trackingPixelUrl(input.recipient.recipientId))}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0">`
    : "";

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f3f7f5;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#0e1c16">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e5eae7;border-radius:12px;padding:32px">
      ${bodyToHtml(merged, {
        recipientId: input.recipient.recipientId,
        trackClicks: input.trackClicks,
      })}
      <hr style="border:0;border-top:1px solid #e5eae7;margin:32px 0 16px">
      <p style="margin:0;font-size:12px;color:#67746c">
        ${escapeHtml(input.senderName)} —
        <a href="${escapeHtml(unsubscribe)}" style="color:#67746c">unsubscribe from these emails</a>
      </p>
    </div>
    ${pixel}
  </body>
</html>`;

  const text = `${merged}\n\n—\nUnsubscribe: ${unsubscribe}`;

  return { html, text };
}

/** Sequence steps are personal one-to-one mail: plain, but still opt-out. */
export function renderSequenceEmail(input: {
  body: string;
  recipient: Omit<RecipientContext, "recipientId">;
  senderName: string;
}): RenderedEmail {
  const merged = applyMergeFields(
    input.body,
    mergeVars({ ...input.recipient, recipientId: "" }),
  );
  const unsubscribe = unsubscribeUrl(input.recipient.unsubscribeToken);

  const html = `<!doctype html>
<html>
  <body style="margin:0;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#0e1c16">
    ${merged
      .split(/\n{2,}/)
      .map(
        (block) =>
          `<p style="margin:0 0 16px">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`,
      )
      .join("\n")}
    <p style="margin:24px 0 0;font-size:12px;color:#67746c">
      <a href="${escapeHtml(unsubscribe)}" style="color:#67746c">No longer want these emails?</a>
    </p>
  </body>
</html>`;

  return { html, text: `${merged}\n\n—\nUnsubscribe: ${unsubscribe}` };
}
