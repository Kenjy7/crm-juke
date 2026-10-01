import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { fireTrigger } from "@/features/automations/engine";
import { getLeadFormBySlug } from "@/features/lead-forms/queries";
import { db } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  leadForms,
  leadSubmissions,
  tasks,
} from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { checkRateLimit } from "@/lib/rate-limit";
import { LEAD_FORM_FIELDS } from "@/features/lead-forms/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FIELD_LEN = 2000;
const MAX_BODY_BYTES = 32 * 1024;
// Only known fields (+ the honeypot) are kept; anything else is dropped so
// the endpoint can't be used to stuff arbitrary blobs into the database.
const ALLOWED_KEYS = new Set<string>([...LEAD_FORM_FIELDS, "website2"]);

function clientIp(req: Request): string {
  return (
    req.headers.get("x-nf-client-connection-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

// Tomorrow as a yyyy-mm-dd date, in local time. Going through
// toISOString() would shift the date back a day for anything submitted
// after 22:00 CET, which would make the follow-up task due "today".
function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function sanitise(v: unknown): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, MAX_FIELD_LEN);
}

async function readPayload(req: Request): Promise<Record<string, string>> {
  const ct = req.headers.get("content-type") ?? "";
  if (ct.includes("application/json")) {
    const data = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (!data || typeof data !== "object") return {};
    return Object.fromEntries(
      Object.entries(data)
        .filter(([k]) => ALLOWED_KEYS.has(k))
        .map(([k, v]) => [k, sanitise(v)]),
    );
  }
  const fd = await req.formData().catch(() => null);
  if (!fd) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v === "string" && ALLOWED_KEYS.has(k)) out[k] = sanitise(v);
  }
  return out;
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ slug: string }> },
) {
  const { slug } = await ctx.params;

  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const ip = clientIp(req);
  const [perIp, perForm] = await Promise.all([
    checkRateLimit({ key: `form:${slug}:ip:${ip}`, limit: 5, windowMinutes: 10 }),
    checkRateLimit({ key: `form:${slug}:all`, limit: 200, windowMinutes: 60 }),
  ]);
  if (!perIp.ok || !perForm.ok) {
    return NextResponse.json(
      { error: "Too many submissions, please try again later" },
      { status: 429 },
    );
  }

  const form = await getLeadFormBySlug(slug);
  if (!form) {
    return NextResponse.json({ error: "Form not found" }, { status: 404 });
  }

  const payload = await readPayload(req);

  // Validate required fields.
  for (const f of form.fields) {
    if (f.required && !payload[f.key]) {
      return NextResponse.json(
        { error: `Missing required field: ${f.key}` },
        { status: 400 },
      );
    }
  }

  // Naive honeypot — clients should add a hidden "website2" field that
  // legit users leave blank; bots tend to fill every field.
  if (payload.website2) {
    await db.insert(leadSubmissions).values({
      workspaceId: form.workspaceId,
      formId: form.id,
      payload,
      status: "spam",
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
      userAgent: req.headers.get("user-agent") ?? null,
      referer: req.headers.get("referer") ?? null,
    });
    return NextResponse.json({ ok: true, deduped: true });
  }

  let companyId: string | null = null;
  let contactId: string | null = null;
  let dealId: string | null = null;

  try {
    if (payload.company_name) {
      const [created] = await db
        .insert(companies)
        .values({
          workspaceId: form.workspaceId,
          name: payload.company_name,
          vatNumber: payload.vat_number || null,
          website: payload.website || null,
          country: payload.country
            ? payload.country.toUpperCase().slice(0, 2)
            : null,
          city: payload.city || null,
        })
        .returning({ id: companies.id });
      companyId = created?.id ?? null;
    }

    const firstName = payload.first_name || "Lead";
    const [createdContact] = await db
      .insert(contacts)
      .values({
        workspaceId: form.workspaceId,
        firstName,
        lastName: payload.last_name || null,
        email: payload.email ? payload.email.toLowerCase() : null,
        phone: payload.phone || null,
        companyId,
        country: payload.country
          ? payload.country.toUpperCase().slice(0, 2)
          : null,
        city: payload.city || null,
        // Everyone arriving through a form starts as an untouched lead,
        // so they show up on /leads instead of vanishing into Contacts.
        leadStatus: "new",
        leadSource: payload.source || form.name,
        leadFormId: form.id,
        leadStatusChangedAt: new Date(),
      })
      .returning({ id: contacts.id });
    contactId = createdContact?.id ?? null;

    // Give the lead a follow-up task due tomorrow — a lead nobody calls
    // is the whole reason leads go cold.
    if (contactId) {
      const fullName = [firstName, payload.last_name]
        .filter(Boolean)
        .join(" ");
      const due = tomorrowIso();
      await db.insert(tasks).values({
        workspaceId: form.workspaceId,
        title: `Follow up lead — ${fullName}`,
        description: payload.message || null,
        dueDate: due,
        contactId,
      });
    }

    if (form.createDeal && contactId) {
      const dealTitle =
        payload.message?.slice(0, 60) ||
        `Lead — ${firstName}${payload.last_name ? ` ${payload.last_name}` : ""}`;
      const [createdDeal] = await db
        .insert(deals)
        .values({
          workspaceId: form.workspaceId,
          title: dealTitle,
          stage: "new",
          contactId,
          companyId,
        })
        .returning({ id: deals.id });
      dealId = createdDeal?.id ?? null;
    }

    const [submission] = await db
      .insert(leadSubmissions)
      .values({
        workspaceId: form.workspaceId,
        formId: form.id,
        payload,
        status: "processed",
        contactId,
        companyId,
        dealId,
        ipAddress: req.headers.get("x-forwarded-for") ?? null,
        userAgent: req.headers.get("user-agent") ?? null,
        referer: req.headers.get("referer") ?? null,
      })
      .returning({ id: leadSubmissions.id });

    await db
      .update(leadForms)
      .set({ submissionCount: form.submissionCount + 1 })
      .where(eq(leadForms.id, form.id));

    if (contactId) {
      await logActivity(db, {
        workspaceId: form.workspaceId,
        actorId: null,
        verb: "created",
        objectType: "contact",
        objectId: contactId,
        metadata: { source: "lead_form", form: form.name },
      });
      await fireTrigger("contact_created", {
        workspaceId: form.workspaceId,
        triggeredObjectType: "contact",
        triggeredObjectId: contactId,
        contactId,
        companyId,
        dealId,
        vars: {
          form_name: form.name,
          first_name: firstName,
          email: payload.email ?? "",
        },
      });
    }
    if (dealId) {
      await fireTrigger("deal_created", {
        workspaceId: form.workspaceId,
        triggeredObjectType: "deal",
        triggeredObjectId: dealId,
        contactId,
        companyId,
        dealId,
        vars: {
          form_name: form.name,
          deal_title: payload.message?.slice(0, 60) ?? "",
        },
      });
    }

    return NextResponse.json({ ok: true, id: submission?.id ?? null });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Submission failed";
    await db.insert(leadSubmissions).values({
      workspaceId: form.workspaceId,
      formId: form.id,
      payload,
      status: "failed",
      error: message.slice(0, 500),
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
      userAgent: req.headers.get("user-agent") ?? null,
      referer: req.headers.get("referer") ?? null,
    });
    return NextResponse.json(
      { error: "Failed to process submission" },
      { status: 500 },
    );
  }
}
