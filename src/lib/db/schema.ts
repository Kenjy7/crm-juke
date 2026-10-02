import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// auth.users lives in Supabase's auth schema and is managed by Supabase.
// We don't model it in Drizzle — userId columns are plain uuid, and the
// FK constraints to auth.users are added in the RLS SQL migration.

export const workspaceMemberRole = pgEnum("workspace_member_role", [
  "owner",
  "admin",
  "member",
  "viewer",
]);

export const dealStage = pgEnum("deal_stage", [
  "new",
  "qualified",
  "proposal",
  "won",
  "lost",
]);

export const activityVerb = pgEnum("activity_verb", [
  "created",
  "updated",
  "deleted",
  "restored",
  "stage_changed",
  "completed",
  "note_added",
  "assigned",
]);

export const activityObjectType = pgEnum("activity_object_type", [
  "contact",
  "company",
  "deal",
  "task",
  "note",
  "quote",
  "invoice",
  "ticket",
]);

export const quoteStatus = pgEnum("quote_status", [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
]);

export const invoiceStatus = pgEnum("invoice_status", [
  "draft",
  "sent",
  "paid",
  "overdue",
  "cancelled",
]);

export const savedViewEntity = pgEnum("saved_view_entity", [
  "deal",
  "contact",
  "company",
  "quote",
  "invoice",
  "task",
]);

export const notificationType = pgEnum("notification_type", [
  "task_assigned",
  "task_due_soon",
  "quote_accepted",
  "quote_rejected",
  "invoice_paid",
  "invoice_overdue",
  "ticket_assigned",
  "ticket_reply",
  "outreach_reply",
]);

export const taskRecurrence = pgEnum("task_recurrence", [
  "none",
  "daily",
  "weekly",
  "monthly",
]);

export const subscriptionInterval = pgEnum("subscription_interval", [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
]);

export const subscriptionStatus = pgEnum("subscription_status", [
  "active",
  "paused",
  "ended",
]);

export const peppolStatus = pgEnum("peppol_status", [
  "queued",
  "sent",
  "delivered",
  "failed",
]);

export const emailDirection = pgEnum("email_direction", [
  "inbound",
  "outbound",
]);

export const emailStatus = pgEnum("email_status", [
  "received",
  "sent",
  "delivered",
  "bounced",
  "failed",
]);

export const customFieldEntity = pgEnum("custom_field_entity", [
  "company",
  "contact",
  "deal",
]);

export const customFieldType = pgEnum("custom_field_type", [
  "text",
  "number",
  "date",
  "boolean",
  "select",
  "url",
]);

// "open" stages count as in-progress; "won" closes the deal positively;
// "lost" closes negatively. Analytics groups deals by these kinds rather
// than by the stage's name, so a workspace can have arbitrary names per
// stage but the math still works.
export const pipelineStageKind = pgEnum("pipeline_stage_kind", [
  "open",
  "won",
  "lost",
]);

// What kind of customer interaction a note records. Plain "note" is an
// internal remark; the rest log contact moments that happened outside the
// CRM (a phone call, a WhatsApp chat, a meeting report).
export const noteKind = pgEnum("note_kind", [
  "note",
  "call",
  "whatsapp",
  "sms",
  "meeting",
]);

export const interactionDirection = pgEnum("interaction_direction", [
  "inbound",
  "outbound",
]);

export const attachmentCategory = pgEnum("attachment_category", [
  "quote",
  "contract",
  "invoice",
  "other",
]);

export const attachmentEntity = pgEnum("attachment_entity", [
  "company",
  "contact",
  "deal",
  "quote",
  "invoice",
]);

export const meetingAttendeeResponse = pgEnum("meeting_attendee_response", [
  "needs_action",
  "accepted",
  "declined",
  "tentative",
]);

export const leadFormField = pgEnum("lead_form_field", [
  "first_name",
  "last_name",
  "email",
  "phone",
  "company_name",
  "vat_number",
  "website",
  "country",
  "city",
  "message",
  "source",
]);

export const leadSubmissionStatus = pgEnum("lead_submission_status", [
  "received",
  "processed",
  "spam",
  "failed",
]);

// Where a contact sits in the lead follow-up flow, *before* it earns a
// deal. `customer` is the terminal happy path (a deal exists);
// `unqualified` the terminal reject.
export const leadStatus = pgEnum("lead_status", [
  "new",
  "contacted",
  "qualified",
  "unqualified",
  "customer",
]);

export const apiKeyScope = pgEnum("api_key_scope", ["read", "write"]);

export const webhookEvent = pgEnum("webhook_event", [
  "contact.created",
  "contact.updated",
  "company.created",
  "company.updated",
  "deal.created",
  "deal.updated",
  "deal.stage_changed",
  "deal.won",
  "deal.lost",
  "invoice.created",
  "invoice.paid",
  "quote.accepted",
]);

export const automationTrigger = pgEnum("automation_trigger", [
  "deal_stage_changed",
  "deal_created",
  "deal_won",
  "deal_lost",
  "invoice_paid",
  "invoice_overdue",
  "contact_created",
  "task_overdue",
]);

// Support ticket lifecycle. "pending" means we're waiting on the customer
// (so it doesn't count against our own queue), "resolved" is an answer the
// customer hasn't confirmed yet, "closed" is done and archived.
export const ticketStatus = pgEnum("ticket_status", [
  "open",
  "pending",
  "resolved",
  "closed",
]);

export const ticketPriority = pgEnum("ticket_priority", [
  "low",
  "normal",
  "high",
  "urgent",
]);

// A "reply" is correspondence with the customer; a "note" is internal and
// never leaves the CRM. Both live on the same timeline so the full history
// of a ticket reads top to bottom.
export const ticketMessageKind = pgEnum("ticket_message_kind", [
  "reply",
  "note",
]);

export const kbArticleStatus = pgEnum("kb_article_status", [
  "draft",
  "published",
  "archived",
]);

export const tagEntity = pgEnum("tag_entity", [
  "company",
  "contact",
  "deal",
  "quote",
  "invoice",
]);

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

const softDelete = {
  deletedAt: timestamp({ withTimezone: true }),
};

const address = {
  addressLine1: text(),
  addressLine2: text(),
  postalCode: text(),
  city: text(),
  country: char({ length: 2 }),
};

export const workspaces = pgTable("workspaces", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  // Issuer details — used as the "from" party on quotes/invoices.
  issuerLegalName: text(),
  issuerVatNumber: text(),
  issuerEmail: text(),
  issuerPhone: text(),
  issuerWebsite: text(),
  issuerAddressLine1: text(),
  issuerAddressLine2: text(),
  issuerPostalCode: text(),
  issuerCity: text(),
  issuerCountry: char({ length: 2 }),
  issuerIban: text(),
  issuerBic: text(),
  defaultCurrency: char({ length: 3 }).notNull().default("EUR"),
  defaultVatRate: numeric({ precision: 5, scale: 2 })
    .notNull()
    .default("21.00"),
  quoteFooterNote: text(),
  // Stripe — single account per workspace, used to issue payment links.
  stripeAccountId: text(),
  stripePublishableKey: text(),
  // Peppol e-invoicing config (sender). Endpoint scheme defaults to
  // "0208" (Belgian CBE/KBO) when issuerVatNumber is set.
  peppolEndpointId: text(),
  peppolEndpointScheme: text(),
  peppolEnabled: boolean().notNull().default(false),
  ...timestamps,
});

export const workspaceMembers = pgTable(
  "workspace_members",
  {
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    role: workspaceMemberRole().notNull().default("member"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.workspaceId, t.userId] }),
    index().on(t.userId),
  ],
);

// SaaS subscription state per workspace. We deliberately keep this lean —
// Stripe is the source of truth, this table just mirrors what we need to
// gate features on without hitting Stripe on every request.
//
// `status` mirrors Stripe's subscription status enum so webhook handlers
// can do a direct copy. `tier` is our own classification (which price ID
// resolves to which feature set).
export const subscriptionTier = pgEnum("subscription_tier", [
  "trial",
  "starter",
  "pro",
]);

export const subscriptionLifecycle = pgEnum("subscription_lifecycle", [
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "incomplete",
  "incomplete_expired",
]);

export const workspaceSubscriptions = pgTable(
  "workspace_subscriptions",
  {
    workspaceId: uuid()
      .primaryKey()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    tier: subscriptionTier().notNull().default("trial"),
    status: subscriptionLifecycle().notNull().default("trialing"),
    stripeCustomerId: text(),
    stripeSubscriptionId: text(),
    stripePriceId: text(),
    seats: integer().notNull().default(1),
    trialEndsAt: timestamp({ withTimezone: true }),
    currentPeriodEndsAt: timestamp({ withTimezone: true }),
    cancelAtPeriodEnd: boolean().notNull().default(false),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("workspace_subscriptions_customer_unique")
      .on(t.stripeCustomerId)
      .where(sql`stripe_customer_id is not null`),
    uniqueIndex("workspace_subscriptions_subscription_unique")
      .on(t.stripeSubscriptionId)
      .where(sql`stripe_subscription_id is not null`),
  ],
);

// Compact bucketed counter for rate limiting. The (key, window_start)
// composite primary key lets us atomically `INSERT ... ON CONFLICT` to
// increment a per-window counter without a separate transaction. Bypasses
// RLS by design — rate-limit keys may be per-user but the table has no
// workspace concept, and the lib only ever reads/writes its own rows.
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text().notNull(),
    windowStart: timestamp({ withTimezone: true }).notNull(),
    count: integer().notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.key, t.windowStart] }),
    index().on(t.windowStart),
  ],
);

// Pending invitations to a workspace. The token lives in the URL the
// invitee clicks and is single-use — accepting deletes the row. We don't
// pre-create the auth.users entry; signup happens on the accept page.
export const workspaceInvites = pgTable(
  "workspace_invites",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    email: text().notNull(),
    role: workspaceMemberRole().notNull().default("member"),
    token: text().notNull(),
    invitedByUserId: uuid(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    acceptedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("workspace_invites_token_unique").on(t.token),
    index().on(t.workspaceId, t.email),
  ],
);

export const companies = pgTable(
  "companies",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    website: text(),
    industry: text(),
    vatNumber: text(),
    notes: text(),
    email: text(),
    phone: text(),
    linkedinUrl: text(),
    employees: integer(),
    foundedYear: integer(),
    enrichedAt: timestamp({ withTimezone: true }),
    customFields: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    // Customer portal — when set, the customer (anyone with the link) can
    // view all their open quotes + invoices in one place.
    portalToken: text(),
    portalLastViewedAt: timestamp({ withTimezone: true }),
    ...address,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
    uniqueIndex("companies_portal_token_unique").on(t.portalToken),
  ],
);

export const contacts = pgTable(
  "contacts",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    firstName: text().notNull(),
    lastName: text(),
    email: text(),
    phone: text(),
    role: text(),
    title: text(),
    linkedinUrl: text(),
    enrichedAt: timestamp({ withTimezone: true }),
    // Marketing consent. Set the moment the contact uses an unsubscribe
    // link; campaign + sequence sends skip anyone with a value here.
    // One-to-one mail from the CRM is unaffected.
    marketingOptOutAt: timestamp({ withTimezone: true }),
    // Stable per-contact secret in unsubscribe links, so a link keeps
    // working across campaigns without exposing the contact id.
    unsubscribeToken: text(),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    // Lead follow-up. NULL means "an ordinary contact" — someone who never
    // entered as a lead — so existing contacts stay off the leads board.
    // A non-null status is what puts a contact on /leads.
    leadStatus: leadStatus(),
    leadSource: text(),
    // Set when the contact came in through a lead form. Plain uuid, like
    // deals.pipelineId — lead_forms is declared further down this file,
    // and a deleted form shouldn't take its leads with it.
    leadFormId: uuid(),
    leadStatusChangedAt: timestamp({ withTimezone: true }),
    customFields: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ...address,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
    index().on(t.companyId),
    index().on(t.workspaceId, t.email),
    index().on(t.workspaceId, t.leadStatus),
    uniqueIndex("contacts_unsubscribe_token_unique").on(t.unsubscribeToken),
  ],
);

export const deals = pgTable(
  "deals",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text().notNull(),
    valueCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    currency: char({ length: 3 }).notNull().default("EUR"),
    stage: dealStage().notNull().default("new"),
    // Custom pipeline + stage. Nullable for backward compat — populated by
    // migration for existing deals; new deals get the default pipeline.
    pipelineId: uuid(),
    stageId: uuid(),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    // The rep who owns this deal. Nullable — a deal can be unassigned, and
    // we don't FK to auth.users (it lives in another schema); membership is
    // enforced in the action layer instead.
    ownerId: uuid(),
    expectedCloseDate: date(),
    // Captured when stage moves to won or lost — for retros + analytics.
    closeReason: text(),
    closeNote: text(),
    closedAt: timestamp({ withTimezone: true }),
    customFields: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
    index().on(t.workspaceId, t.stage),
    index().on(t.contactId),
    index().on(t.companyId),
    index().on(t.workspaceId, t.ownerId),
  ],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text(),
    dueDate: date(),
    completed: boolean().notNull().default(false),
    completedAt: timestamp({ withTimezone: true }),
    contactId: uuid().references(() => contacts.id, { onDelete: "cascade" }),
    companyId: uuid().references(() => companies.id, { onDelete: "cascade" }),
    dealId: uuid().references(() => deals.id, { onDelete: "cascade" }),
    assigneeId: uuid(),
    recurrence: taskRecurrence().notNull().default("none"),
    recurrenceUntil: date(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.completed, t.dueDate),
    index().on(t.assigneeId),
    check(
      "tasks_one_relation",
      sql`num_nonnulls(${t.contactId}, ${t.companyId}, ${t.dealId}) = 1`,
    ),
  ],
);

export const notes = pgTable(
  "notes",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    content: text().notNull(),
    kind: noteKind().notNull().default("note"),
    // Only meaningful for calls and messages — who reached out to whom.
    direction: interactionDirection(),
    // When the interaction took place; can lie in the past when logging a
    // call after the fact. Timeline ordering uses this, not createdAt.
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    durationMinutes: integer(),
    contactId: uuid().references(() => contacts.id, { onDelete: "cascade" }),
    companyId: uuid().references(() => companies.id, { onDelete: "cascade" }),
    dealId: uuid().references(() => deals.id, { onDelete: "cascade" }),
    createdById: uuid(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.contactId),
    index().on(t.companyId),
    index().on(t.dealId),
    check(
      "notes_one_relation",
      sql`num_nonnulls(${t.contactId}, ${t.companyId}, ${t.dealId}) = 1`,
    ),
  ],
);

export const quotes = pgTable(
  "quotes",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    number: text().notNull(),
    title: text(),
    status: quoteStatus().notNull().default("draft"),
    currency: char({ length: 3 }).notNull().default("EUR"),
    issueDate: date().notNull(),
    validUntil: date(),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    notes: text(),
    // Cached totals — recomputed on every line change.
    subtotalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    vatCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    totalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    sentAt: timestamp({ withTimezone: true }),
    acceptedAt: timestamp({ withTimezone: true }),
    rejectedAt: timestamp({ withTimezone: true }),
    // Public share link — when set, anyone with the token can view + accept/reject.
    publicToken: text(),
    publicViewedAt: timestamp({ withTimezone: true }),
    publicResponseNote: text(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
    index().on(t.workspaceId, t.status),
    index().on(t.companyId),
    index().on(t.dealId),
    uniqueIndex("quotes_workspace_number_unique").on(t.workspaceId, t.number),
    uniqueIndex("quotes_public_token_unique").on(t.publicToken),
  ],
);

export const quoteLines = pgTable(
  "quote_lines",
  {
    id: uuid().primaryKey().defaultRandom(),
    quoteId: uuid()
      .notNull()
      .references(() => quotes.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    description: text().notNull(),
    quantity: numeric({ precision: 12, scale: 3 }).notNull(),
    unitPriceCents: bigint({ mode: "bigint" }).notNull(),
    vatRate: numeric({ precision: 5, scale: 2 }).notNull(),
  },
  (t) => [
    index().on(t.quoteId),
    uniqueIndex("quote_lines_quote_position_unique").on(t.quoteId, t.position),
  ],
);

export const timeEntries = pgTable(
  "time_entries",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    dealId: uuid()
      .notNull()
      .references(() => deals.id, { onDelete: "cascade" }),
    date: date().notNull(),
    minutes: integer().notNull(),
    description: text().notNull(),
    // Hourly rate snapshot in cents — captured per entry so rate changes
    // don't retroactively change historical entries.
    hourlyRateCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    // Set when the entry has been added to an invoice (invoice_lines row).
    invoicedAt: timestamp({ withTimezone: true }),
    invoiceId: uuid().references(() => invoices.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.date.desc()),
    index().on(t.dealId),
    index().on(t.userId),
    index().on(t.workspaceId, t.invoicedAt),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    number: text().notNull(),
    title: text(),
    status: invoiceStatus().notNull().default("draft"),
    currency: char({ length: 3 }).notNull().default("EUR"),
    issueDate: date().notNull(),
    dueDate: date().notNull(),
    paymentTerms: text(),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    // Source quote (when invoice was generated from a quote).
    quoteId: uuid().references(() => quotes.id, { onDelete: "set null" }),
    notes: text(),
    // Cached totals — recomputed on every line change.
    subtotalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    vatCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    totalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    sentAt: timestamp({ withTimezone: true }),
    paidAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    // Last automated dunning email sent — paces the reminder cadence.
    lastRemindedAt: timestamp({ withTimezone: true }),
    reminderCount: integer().notNull().default(0),
    // Public share link — when set, anyone with the token can view + pay.
    publicToken: text(),
    publicViewedAt: timestamp({ withTimezone: true }),
    // Stripe — payment link / checkout session for online payment.
    stripeCheckoutSessionId: text(),
    stripePaymentIntentId: text(),
    stripePaymentLinkUrl: text(),
    // Source recurring template (when invoice was generated by the cron).
    recurringInvoiceId: uuid(),
    // Peppol e-invoicing dispatch state.
    peppolStatus: peppolStatus(),
    peppolMessageId: text(),
    peppolSentAt: timestamp({ withTimezone: true }),
    peppolError: text(),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
    index().on(t.workspaceId, t.status),
    index().on(t.workspaceId, t.dueDate),
    index().on(t.companyId),
    index().on(t.dealId),
    index().on(t.quoteId),
    uniqueIndex("invoices_workspace_number_unique").on(t.workspaceId, t.number),
    uniqueIndex("invoices_public_token_unique").on(t.publicToken),
  ],
);

export const invoiceLines = pgTable(
  "invoice_lines",
  {
    id: uuid().primaryKey().defaultRandom(),
    invoiceId: uuid()
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    description: text().notNull(),
    quantity: numeric({ precision: 12, scale: 3 }).notNull(),
    unitPriceCents: bigint({ mode: "bigint" }).notNull(),
    vatRate: numeric({ precision: 5, scale: 2 }).notNull(),
  },
  (t) => [
    index().on(t.invoiceId),
    uniqueIndex("invoice_lines_invoice_position_unique").on(
      t.invoiceId,
      t.position,
    ),
  ],
);

export const savedViews = pgTable(
  "saved_views",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    entity: savedViewEntity().notNull(),
    name: text().notNull(),
    queryString: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.workspaceId, t.userId, t.entity)],
);

export const notifications = pgTable(
  "notifications",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    type: notificationType().notNull(),
    title: text().notNull(),
    body: text(),
    link: text(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.userId, t.createdAt.desc()),
    index().on(t.userId, t.readAt),
  ],
);

export const tags = pgTable(
  "tags",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    color: text().notNull().default("zinc"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId),
    uniqueIndex("tags_workspace_name_unique").on(t.workspaceId, t.name),
  ],
);

// Polymorphic junction. No FK on entityId — soft refs cleaned up by app code.
export const tagAssignments = pgTable(
  "tag_assignments",
  {
    tagId: uuid()
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
    entity: tagEntity().notNull(),
    entityId: uuid().notNull(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tagId, t.entity, t.entityId] }),
    index().on(t.entity, t.entityId),
    index().on(t.workspaceId),
  ],
);

// Templates for recurring (subscription-style) invoices. The cron job
// reads `nextRunDate <= today` and inserts a new invoice from the lines.
export const recurringInvoices = pgTable(
  "recurring_invoices",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text(),
    status: subscriptionStatus().notNull().default("active"),
    interval: subscriptionInterval().notNull(),
    intervalCount: integer().notNull().default(1),
    currency: char({ length: 3 }).notNull().default("EUR"),
    paymentTerms: text(),
    dueDays: integer().notNull().default(30),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    notes: text(),
    // Cached unit-price totals for the next-issued invoice (informational).
    subtotalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    vatCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    totalCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    startDate: date().notNull(),
    endDate: date(),
    nextRunDate: date().notNull(),
    lastRunAt: timestamp({ withTimezone: true }),
    autoSend: boolean().notNull().default(false),
    issuedCount: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.status, t.nextRunDate),
    index().on(t.companyId),
  ],
);

export const recurringInvoiceLines = pgTable(
  "recurring_invoice_lines",
  {
    id: uuid().primaryKey().defaultRandom(),
    recurringInvoiceId: uuid()
      .notNull()
      .references(() => recurringInvoices.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    description: text().notNull(),
    quantity: numeric({ precision: 12, scale: 3 }).notNull(),
    unitPriceCents: bigint({ mode: "bigint" }).notNull(),
    vatRate: numeric({ precision: 5, scale: 2 }).notNull(),
  },
  (t) => [
    index().on(t.recurringInvoiceId),
    uniqueIndex("recurring_invoice_lines_position_unique").on(
      t.recurringInvoiceId,
      t.position,
    ),
  ],
);

// API keys for the public REST API. We store only the SHA-256 hash of the
// raw key + a non-secret prefix so users can recognise their keys without
// us being able to leak them. Scope is "read" or "write".
export const apiKeys = pgTable(
  "api_keys",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    keyPrefix: text().notNull(),
    keyHash: text().notNull(),
    scope: apiKeyScope().notNull().default("read"),
    createdById: uuid(),
    lastUsedAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId),
    uniqueIndex("api_keys_hash_unique").on(t.keyHash),
  ],
);

// Outgoing webhooks subscribe a URL to specific events. When an event
// fires we POST a JSON payload signed with HMAC-SHA256(secret).
export const webhookEndpoints = pgTable(
  "webhook_endpoints",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    url: text().notNull(),
    secret: text().notNull(),
    events: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    enabled: boolean().notNull().default(true),
    description: text(),
    lastDeliveryAt: timestamp({ withTimezone: true }),
    lastStatusCode: integer(),
    consecutiveFailures: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [index().on(t.workspaceId)],
);

export const webhookDeliveries = pgTable(
  "webhook_deliveries",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    endpointId: uuid()
      .notNull()
      .references(() => webhookEndpoints.id, { onDelete: "cascade" }),
    event: text().notNull(),
    statusCode: integer(),
    durationMs: integer(),
    error: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.createdAt.desc()),
    index().on(t.endpointId, t.createdAt.desc()),
  ],
);

// Lead capture forms. Each form defines an ordered list of field keys
// (typed via the lead_form_field enum). Submissions are stored raw and
// then turned into a contact (+ optional company/deal) in one transaction.
export const leadForms = pgTable(
  "lead_forms",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    slug: text().notNull(),
    description: text(),
    successMessage: text().notNull().default("Thanks — we'll be in touch."),
    redirectUrl: text(),
    fields: jsonb()
      .$type<{ key: string; label: string; required: boolean }[]>()
      .notNull()
      .default([]),
    createDeal: boolean().notNull().default(false),
    defaultPipelineId: uuid(),
    defaultStageId: uuid(),
    enabled: boolean().notNull().default(true),
    submissionCount: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId),
    uniqueIndex("lead_forms_slug_unique").on(t.slug),
  ],
);

export const leadSubmissions = pgTable(
  "lead_submissions",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    formId: uuid()
      .notNull()
      .references(() => leadForms.id, { onDelete: "cascade" }),
    payload: jsonb().$type<Record<string, string>>().notNull().default({}),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    status: leadSubmissionStatus().notNull().default("received"),
    error: text(),
    ipAddress: text(),
    userAgent: text(),
    referer: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.createdAt.desc()),
    index().on(t.formId, t.createdAt.desc()),
  ],
);

// Saved prospect searches (Google Maps, KBO). They run weekly and drop
// what they find into `prospects` for review; nothing becomes a lead
// until someone accepts it. `cursor` holds a paged KBO scan that didn't
// fit in one run, so the next cron run carries on where it stopped.
export const prospectSearches = pgTable(
  "prospect_searches",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    source: text().$type<"google_places" | "kbo">().notNull(),
    config: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    autoRun: boolean().notNull().default(true),
    cursor: jsonb().$type<Record<string, unknown>>(),
    lastRunAt: timestamp({ withTimezone: true }),
    lastFoundCount: integer(),
    lastError: text(),
    ...timestamps,
  },
  (t) => [index().on(t.workspaceId)],
);

// One business found by a prospect search. Unique per source + external
// id (Google place id, KBO number), so weekly re-runs only add new ones
// and a dismissed prospect never comes back.
export const prospects = pgTable(
  "prospects",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    searchId: uuid().references(() => prospectSearches.id, {
      onDelete: "set null",
    }),
    // "research": added by hand or by an assistant, not by a saved search.
    source: text().$type<"google_places" | "kbo" | "research">().notNull(),
    externalId: text().notNull(),
    name: text().notNull(),
    category: text(),
    // Why this is a prospect (e.g. "only a Facebook page"); copied to the
    // company's notes when the prospect is added.
    notes: text(),
    website: text(),
    email: text(),
    phone: text(),
    vatNumber: text(),
    foundedOn: date(),
    mapsUrl: text(),
    status: text().$type<"new" | "added" | "dismissed">().notNull().default("new"),
    // Why it was dismissed (see DISMISS_REASONS); the finder learns from
    // these which kinds of prospects to rank lower next time.
    dismissReason: text(),
    dismissNote: text(),
    reviewedAt: timestamp({ withTimezone: true }),
    // The automatic warm check (features/prospects/qualify.ts): 0–100, how
    // likely this is a reachable business with work Juke can take over,
    // and the reasons behind it in plain words. Null until checked.
    warmth: integer(),
    warmthReasons: jsonb().$type<{ positive: boolean; text: string }[]>(),
    qualifiedAt: timestamp({ withTimezone: true }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    ...address,
    ...timestamps,
  },
  (t) => [
    uniqueIndex("prospects_source_external_unique").on(
      t.workspaceId,
      t.source,
      t.externalId,
    ),
    index().on(t.workspaceId, t.status),
    index().on(t.workspaceId, t.status, t.warmth),
  ],
);

// Outreach on one prospect: what we found out about the business
// (website, KBO, Google), the AI's read of it, and the mail you approve and
// send. At most one per prospect. `step` is the mail being drafted or sent
// next: 0 the first mail, 1 and 2 the follow-ups. Shapes of the jsonb
// columns live in features/outreach/schemas.ts.
export const outreach = pgTable(
  "outreach",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    prospectId: uuid()
      .notNull()
      .references(() => prospects.id, { onDelete: "cascade" }),
    // The lead the mail went to; set when the first mail is sent.
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    status: text()
      // queued: approved, waiting for the send job. blocked: a send check
      // took it out of the queue (the reason is on the outreach_messages row).
      .$type<
        "enriched" | "skipped" | "draft_ready" | "queued" | "sent" | "replied" | "opted_out" | "no_reply" | "blocked"
      >()
      .notNull()
      .default("enriched"),
    enrichment: jsonb().$type<Record<string, unknown>>(),
    enrichedAt: timestamp({ withTimezone: true }),
    analysis: jsonb().$type<Record<string, unknown>>(),
    score: integer(),
    sector: text(),
    analyzedAt: timestamp({ withTimezone: true }),
    contactName: text(),
    recipientEmail: text(),
    salutation: text().$type<"u" | "jullie">().notNull().default("u"),
    step: integer().notNull().default(0),
    subject: text(),
    body: text(),
    // The first mail as it went out; follow-ups build on it.
    firstSubject: text(),
    firstBody: text(),
    firstSentAt: timestamp({ withTimezone: true }),
    lastSentAt: timestamp({ withTimezone: true }),
    // Where the mail sequence stands. `status` above tracks the research
    // and draft work; this tracks the sequence once mail goes out, so a
    // reply can pause it without losing where the draft was.
    sequenceStatus: text()
      .$type<"not_started" | "active" | "paused" | "answered" | "completed" | "stopped">()
      .notNull()
      .default("not_started"),
    // What to do next with this lead, and when.
    nextActionAt: timestamp({ withTimezone: true }),
    nextActionType: text().$type<"follow_up" | "recontact" | "call" | "linkedin" | "review">(),
    repliedAt: timestamp({ withTimezone: true }),
    optedOutAt: timestamp({ withTimezone: true }),
    // The person at this address agreed to be mailed: lets cold mail go to
    // a personal address (send-rules.ts). Only counts for this address.
    consentEmail: text(),
    consentAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("outreach_prospect_unique").on(t.prospectId),
    index().on(t.workspaceId, t.status),
    index().on(t.workspaceId, t.sequenceStatus, t.nextActionAt),
  ],
);

// Every contact moment with a lead, in and out, on any channel: the mail
// history and the counter both read from here. Mail rows point at the
// email_messages row the inbox shows, so the text isn't the only copy that
// matters there. A lead's number of contact moments is the count of
// outgoing, sent rows; it's never stored separately.
export const outreachMessages = pgTable(
  "outreach_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    // The lead. Null only for a draft written before the lead existed.
    contactId: uuid().references(() => contacts.id, { onDelete: "cascade" }),
    outreachId: uuid().references(() => outreach.id, { onDelete: "set null" }),
    direction: text().$type<"out" | "in">().notNull(),
    channel: text().$type<"email" | "phone" | "linkedin">().notNull().default("email"),
    status: text()
      .$type<"draft" | "approved" | "sending" | "sent" | "failed" | "received">()
      .notNull(),
    subject: text(),
    body: text(),
    messageId: text(),
    inReplyTo: text(),
    sentAt: timestamp({ withTimezone: true }),
    // 1, 2, 3: which mail of the sequence this is. Null outside a sequence.
    step: integer(),
    // For incoming messages: how the reply was classified (interest, out of
    // office, …). Null until classified.
    category: text(),
    error: text(),
    emailMessageId: uuid().references(() => emailMessages.id, { onDelete: "set null" }),
    userId: uuid(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.contactId, t.sentAt),
    index().on(t.outreachId, t.sentAt),
    uniqueIndex("outreach_messages_email_message_unique").on(t.emailMessageId),
    uniqueIndex("outreach_messages_workspace_message_id_unique").on(t.workspaceId, t.messageId),
  ],
);

// Addresses and domains outreach never mails. `value` is a lowercased full
// address or a bare domain. Bounces land here too, with reason "bounce".
export const outreachExclusions = pgTable(
  "outreach_exclusions",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    value: text().notNull(),
    reason: text().$type<"manual" | "bounce">().notNull().default("manual"),
    note: text(),
    createdBy: uuid(),
    ...timestamps,
  },
  (t) => [uniqueIndex("outreach_exclusions_workspace_value_unique").on(t.workspaceId, t.value)],
);

// Contact moments outside mail (phase 5): call and LinkedIn tasks after
// the second mail of a sequence, plus the recontact/review work the AI
// sorting creates. Separate from the generic `tasks` table on purpose:
// these rows carry an outcome that feeds back into the sequence.
export const outreachTasks = pgTable(
  "outreach_tasks",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "cascade" }),
    outreachId: uuid().references(() => outreach.id, { onDelete: "cascade" }),
    type: text().$type<"call" | "linkedin" | "recontact" | "review">().notNull(),
    status: text().$type<"open" | "done" | "skipped">().notNull().default("open"),
    dueDate: date().notNull(),
    note: text(),
    // Only for call/linkedin, asked when the task is ticked off.
    outcome: text().$type<"reached" | "not_reached" | "voicemail" | "interested" | "not_interested">(),
    assigneeId: uuid(),
    completedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.status, t.dueDate),
    index().on(t.outreachId, t.status),
  ],
);

// Send job settings, one row per workspace. `nextSendAt` spaces the mails
// out: the job sends nothing before it, and pushes it 2 to 8 minutes on
// after every mail.
export const outreachSettings = pgTable("outreach_settings", {
  workspaceId: uuid()
    .primaryKey()
    .references(() => workspaces.id, { onDelete: "cascade" }),
  dailyLimit: integer().notNull().default(10),
  // Provinces cold mail may go to (PROVINCES in send-rules.ts).
  regions: text()
    .array()
    .notNull()
    .default(sql`'{vlaams_brabant,limburg}'::text[]`),
  nextSendAt: timestamp({ withTimezone: true }),
  ...timestamps,
});

// Workflow automations — fire actions when a trigger event happens. The
// `actions` jsonb is a sequence of {type, config} steps; the engine
// executes them in order and records outcomes in automation_runs.
export const automations = pgTable(
  "automations",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    trigger: automationTrigger().notNull(),
    triggerConfig: jsonb()
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    actions: jsonb()
      .$type<{ type: string; config: Record<string, unknown> }[]>()
      .notNull()
      .default([]),
    enabled: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    lastRunAt: timestamp({ withTimezone: true }),
    runCount: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.trigger, t.enabled),
    index().on(t.workspaceId, t.position),
  ],
);

export const automationRuns = pgTable(
  "automation_runs",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    automationId: uuid()
      .notNull()
      .references(() => automations.id, { onDelete: "cascade" }),
    triggeredObjectType: text(),
    triggeredObjectId: uuid(),
    status: text().notNull(),
    error: text(),
    actionLog: jsonb()
      .$type<{ type: string; ok: boolean; message?: string }[]>()
      .notNull()
      .default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.createdAt.desc()),
    index().on(t.automationId, t.createdAt.desc()),
  ],
);

// Meetings + attendees. The meeting record is the calendar entry; attendees
// are either contacts in the CRM (contactId) or freeform email addresses
// for external participants.
export const meetings = pgTable(
  "meetings",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text().notNull(),
    description: text(),
    location: text(),
    conferenceUrl: text(),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    allDay: boolean().notNull().default(false),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    organizerId: uuid(),
    cancelledAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.startsAt.desc()),
    index().on(t.contactId),
    index().on(t.dealId),
    index().on(t.companyId),
  ],
);

export const meetingAttendees = pgTable(
  "meeting_attendees",
  {
    id: uuid().primaryKey().defaultRandom(),
    meetingId: uuid()
      .notNull()
      .references(() => meetings.id, { onDelete: "cascade" }),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    email: text(),
    name: text(),
    response: meetingAttendeeResponse().notNull().default("needs_action"),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.meetingId), index().on(t.workspaceId)],
);

// File attachments stored in Supabase Storage. We keep a DB row per file
// so we can query/list/audit without round-tripping to storage every time;
// the actual bytes live at storage_path inside the configured bucket.
export const attachments = pgTable(
  "attachments",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    entity: attachmentEntity().notNull(),
    entityId: uuid().notNull(),
    fileName: text().notNull(),
    category: attachmentCategory().notNull().default("other"),
    mimeType: text(),
    sizeBytes: integer().notNull().default(0),
    storagePath: text().notNull(),
    uploadedById: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.entity, t.entityId),
    index().on(t.workspaceId, t.createdAt.desc()),
  ],
);

// Pipelines + stages let workspaces customise their sales process. Each
// workspace seeds a "Default" pipeline with classic stages on first deal
// creation; users can add more via settings.
export const pipelines = pgTable(
  "pipelines",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    isDefault: boolean().notNull().default(false),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.position),
    uniqueIndex("pipelines_workspace_name_unique").on(t.workspaceId, t.name),
  ],
);

export const pipelineStages = pgTable(
  "pipeline_stages",
  {
    id: uuid().primaryKey().defaultRandom(),
    pipelineId: uuid()
      .notNull()
      .references(() => pipelines.id, { onDelete: "cascade" }),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    kind: pipelineStageKind().notNull().default("open"),
    color: text().notNull().default("zinc"),
    probability: integer().notNull().default(0),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.pipelineId, t.position), index().on(t.workspaceId)],
);

// Custom field definitions per workspace + entity. Values live in the
// `custom_fields` jsonb column on each entity, keyed by `key`.
export const customFieldDefinitions = pgTable(
  "custom_field_definitions",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    entity: customFieldEntity().notNull(),
    key: text().notNull(),
    label: text().notNull(),
    type: customFieldType().notNull(),
    options: jsonb().$type<string[]>().notNull().default([]),
    required: boolean().notNull().default(false),
    position: integer().notNull().default(0),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.entity, t.position),
    uniqueIndex("custom_field_def_workspace_entity_key_unique").on(
      t.workspaceId,
      t.entity,
      t.key,
    ),
  ],
);

// Persisted log of every email handled by the CRM (sent + received).
// Matches inbound mail to contacts by from/to address, and stores enough
// of the body to render a thread in-app without re-fetching from any
// upstream mailbox.
export const emailMessages = pgTable(
  "email_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    direction: emailDirection().notNull(),
    status: emailStatus(),
    messageId: text(),
    inReplyTo: text(),
    threadKey: text(),
    fromEmail: text().notNull(),
    fromName: text(),
    toEmails: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    ccEmails: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    subject: text(),
    textBody: text(),
    htmlBody: text(),
    sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    userId: uuid(),
    readAt: timestamp({ withTimezone: true }),
    error: text(),
    rawProvider: text(),
    // Set for mail synced from (or sent through) a connected mailbox —
    // the provider's own message id, used to act on it in that mailbox.
    mailAccountId: uuid().references(() => mailAccounts.id, {
      onDelete: "set null",
    }),
    externalId: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.sentAt.desc()),
    index().on(t.workspaceId, t.contactId, t.sentAt.desc()),
    index().on(t.workspaceId, t.threadKey),
    uniqueIndex("email_messages_workspace_message_id_unique").on(
      t.workspaceId,
      t.messageId,
    ),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    actorId: uuid(),
    verb: activityVerb().notNull(),
    objectType: activityObjectType().notNull(),
    objectId: uuid().notNull(),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId, t.createdAt.desc()),
    index().on(t.objectType, t.objectId),
  ],
);

// Reusable presets for quote/invoice line items. A freelancer typically
// has 5–20 standing offerings (day rate, audit, retainer) — saving them
// once and inserting with one click beats retyping every quote.
export const lineItemTemplates = pgTable(
  "line_item_templates",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text().notNull(),
    defaultQuantity: numeric({ precision: 12, scale: 3 })
      .notNull()
      .default("1"),
    defaultUnitPriceCents: bigint({ mode: "bigint" })
      .notNull()
      .default(sql`0`),
    defaultVatRate: numeric({ precision: 5, scale: 2 })
      .notNull()
      .default("21.00"),
    ...timestamps,
  },
  (t) => [index().on(t.workspaceId, t.name)],
);

// Each member can paste an iCalendar (ICS) URL — typically the "secret
// address in iCal format" from Google Calendar — and the workspace renders
// the events on /calendar so the team has a shared view of who's busy.
// Read-only by design; richer real-time sync arrives via OAuth later.
export const externalCalendars = pgTable(
  "external_calendars",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    name: text().notNull(),
    icsUrl: text().notNull(),
    color: text().notNull().default("blue"),
    enabled: boolean().notNull().default(true),
    lastSyncedAt: timestamp({ withTimezone: true }),
    lastEventCount: integer(),
    lastError: text(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.userId),
    index().on(t.workspaceId, t.enabled),
  ],
);

export const mailAccountProvider = pgEnum("mail_account_provider", [
  "microsoft",
]);

// A user's own mailbox, connected over OAuth. Mail with known contacts is
// synced into email_messages and CRM mail is sent from this address.
// Tokens are encrypted at rest (see lib/crypto.ts) and only ever used
// server-side.
export const mailAccounts = pgTable(
  "mail_accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    provider: mailAccountProvider().notNull(),
    email: text().notNull(),
    displayName: text(),
    accessTokenEnc: text().notNull(),
    refreshTokenEnc: text().notNull(),
    tokenExpiresAt: timestamp({ withTimezone: true }).notNull(),
    // Graph delta links (or a pending nextLink while a round is unfinished).
    inboxSyncLink: text(),
    sentSyncLink: text(),
    // Opt-in: mail from an unknown sender addressed to this mailbox
    // creates a new lead (see mail-accounts/auto-lead.ts). NULL = off; the
    // timestamp keeps a re-sync of older mail from flooding the board.
    autoCreateLeadsSince: timestamp({ withTimezone: true }),
    lastSyncedAt: timestamp({ withTimezone: true }),
    lastError: text(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("mail_accounts_user_provider_unique").on(
      t.workspaceId,
      t.userId,
      t.provider,
    ),
  ],
);

// Support tickets. `number` is a per-workspace running counter so the team
// can refer to "#42" in mail with a customer; the uuid stays the internal
// key. A ticket links to at most one contact/company/deal — unlike tasks
// there's no check constraint, because a ticket can start life as a mail
// from an unknown address and get linked to a contact later.
export const tickets = pgTable(
  "tickets",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    number: integer().notNull(),
    subject: text().notNull(),
    description: text(),
    status: ticketStatus().notNull().default("open"),
    priority: ticketPriority().notNull().default("normal"),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    dealId: uuid().references(() => deals.id, { onDelete: "set null" }),
    assigneeId: uuid(),
    createdById: uuid(),
    // The inbox message this ticket was raised from, when it came from mail.
    sourceEmailId: uuid().references(() => emailMessages.id, {
      onDelete: "set null",
    }),
    dueDate: date(),
    // Set on the first customer-facing reply — the basis for response-time
    // reporting. `lastMessageAt` drives the default "most recently active
    // first" ordering on the ticket list.
    firstRepliedAt: timestamp({ withTimezone: true }),
    resolvedAt: timestamp({ withTimezone: true }),
    closedAt: timestamp({ withTimezone: true }),
    lastMessageAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.status, t.lastMessageAt.desc()),
    index().on(t.workspaceId, t.assigneeId),
    index().on(t.contactId),
    index().on(t.companyId),
    index().on(t.dealId),
    uniqueIndex("tickets_workspace_number_unique").on(t.workspaceId, t.number),
  ],
);

export const ticketMessages = pgTable(
  "ticket_messages",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    ticketId: uuid()
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    kind: ticketMessageKind().notNull().default("reply"),
    body: text().notNull(),
    // Exactly one of these identifies the author: a workspace member wrote
    // it (authorId), or it arrived from the customer (authorContactId).
    authorId: uuid(),
    authorContactId: uuid().references(() => contacts.id, {
      onDelete: "set null",
    }),
    emailMessageId: uuid().references(() => emailMessages.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.ticketId, t.createdAt), index().on(t.workspaceId)],
);

// Knowledge base articles — the answers the team reaches for while handling
// tickets. Internal-only: there's no public route to these, so `status`
// governs visibility inside the workspace (drafts stay out of the way,
// archived articles stop showing up in the default list).
export const kbArticles = pgTable(
  "kb_articles",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text().notNull(),
    slug: text().notNull(),
    // Short answer shown in list + search results, so a scanning reader
    // often doesn't need to open the article at all.
    excerpt: text(),
    body: text().notNull(),
    category: text(),
    keywords: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: kbArticleStatus().notNull().default("draft"),
    createdById: uuid(),
    updatedById: uuid(),
    publishedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.status, t.updatedAt.desc()),
    index().on(t.workspaceId, t.category),
    uniqueIndex("kb_articles_workspace_slug_unique").on(t.workspaceId, t.slug),
  ],
);

// ============================================================================
// Marketing automation — segments, campaigns, nurture sequences.
// ============================================================================

// "all" = every rule must match (AND), "any" = at least one (OR).
export const segmentMatch = pgEnum("segment_match", ["all", "any"]);

export const campaignStatus = pgEnum("campaign_status", [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "paused",
  "cancelled",
]);

export const campaignRecipientStatus = pgEnum("campaign_recipient_status", [
  "pending",
  "sent",
  "failed",
  "skipped",
]);

export const sequenceEnrollmentStatus = pgEnum("sequence_enrollment_status", [
  "active",
  "completed",
  "stopped",
  "failed",
]);

// A saved audience: rules evaluated against contacts at the moment you ask.
// Members are never stored — a segment always reflects today's data.
export const segments = pgTable(
  "segments",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    match: segmentMatch().notNull().default("all"),
    rules: jsonb()
      .$type<{ field: string; op: string; value: string }[]>()
      .notNull()
      .default([]),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId),
    uniqueIndex("segments_workspace_name_unique").on(t.workspaceId, t.name),
  ],
);

// One bulk mailing. Recipients are frozen into campaign_recipients when the
// campaign is queued, so editing the segment afterwards can't change who
// gets it — and a half-finished send can always resume where it stopped.
export const campaigns = pgTable(
  "campaigns",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    subject: text().notNull(),
    // Plain text with {{first_name}}-style placeholders; rendered to HTML
    // (paragraphs, links, tracking, unsubscribe footer) at send time.
    body: text().notNull().default(""),
    segmentId: uuid().references(() => segments.id, { onDelete: "set null" }),
    status: campaignStatus().notNull().default("draft"),
    trackOpens: boolean().notNull().default(true),
    trackClicks: boolean().notNull().default(true),
    scheduledAt: timestamp({ withTimezone: true }),
    startedAt: timestamp({ withTimezone: true }),
    finishedAt: timestamp({ withTimezone: true }),
    // Whose mailbox the campaign goes out from; set when it's queued.
    senderUserId: uuid(),
    recipientCount: integer().notNull().default(0),
    sentCount: integer().notNull().default(0),
    failedCount: integer().notNull().default(0),
    openCount: integer().notNull().default(0),
    clickCount: integer().notNull().default(0),
    unsubscribeCount: integer().notNull().default(0),
    lastError: text(),
    ...timestamps,
  },
  (t) => [
    index().on(t.workspaceId, t.createdAt.desc()),
    index().on(t.status, t.scheduledAt),
  ],
);

export const campaignRecipients = pgTable(
  "campaign_recipients",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    campaignId: uuid()
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    // Snapshot of the address used — the contact's email may change later.
    email: text().notNull(),
    status: campaignRecipientStatus().notNull().default("pending"),
    sentAt: timestamp({ withTimezone: true }),
    openedAt: timestamp({ withTimezone: true }),
    openCount: integer().notNull().default(0),
    clickedAt: timestamp({ withTimezone: true }),
    clickCount: integer().notNull().default(0),
    unsubscribedAt: timestamp({ withTimezone: true }),
    error: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("campaign_recipients_campaign_contact_unique").on(
      t.campaignId,
      t.contactId,
    ),
    index().on(t.campaignId, t.status),
    index().on(t.workspaceId, t.contactId),
  ],
);

// A nurture track: a series of mails sent one by one, with a wait between
// steps, until the contact replies, buys, or reaches the end.
export const sequences = pgTable(
  "sequences",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    name: text().notNull(),
    description: text(),
    // When set, contacts entering this segment are enrolled automatically.
    segmentId: uuid().references(() => segments.id, { onDelete: "set null" }),
    autoEnroll: boolean().notNull().default(false),
    enabled: boolean().notNull().default(true),
    // Guard rails — a nurture track should stop the moment it worked.
    stopOnReply: boolean().notNull().default(true),
    stopOnDealWon: boolean().notNull().default(true),
    // Whose mailbox the steps are sent from.
    senderUserId: uuid(),
    enrolledCount: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [index().on(t.workspaceId), index().on(t.workspaceId, t.enabled)],
);

export const sequenceSteps = pgTable(
  "sequence_steps",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sequenceId: uuid()
      .notNull()
      .references(() => sequences.id, { onDelete: "cascade" }),
    position: integer().notNull().default(0),
    // Days to wait after the previous step (or after enrolling, for step 1).
    waitDays: integer().notNull().default(0),
    subject: text().notNull(),
    body: text().notNull().default(""),
    ...timestamps,
  },
  (t) => [index().on(t.sequenceId, t.position), index().on(t.workspaceId)],
);

export const sequenceEnrollments = pgTable(
  "sequence_enrollments",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid()
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    sequenceId: uuid()
      .notNull()
      .references(() => sequences.id, { onDelete: "cascade" }),
    contactId: uuid()
      .notNull()
      .references(() => contacts.id, { onDelete: "cascade" }),
    status: sequenceEnrollmentStatus().notNull().default("active"),
    // Index of the next step to send (0-based).
    currentStep: integer().notNull().default(0),
    nextRunAt: timestamp({ withTimezone: true }),
    lastSentAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    stopReason: text(),
    error: text(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("sequence_enrollments_sequence_contact_unique").on(
      t.sequenceId,
      t.contactId,
    ),
    index().on(t.status, t.nextRunAt),
    index().on(t.workspaceId, t.contactId),
  ],
);

export type Workspace = typeof workspaces.$inferSelect;
export type Segment = typeof segments.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type CampaignRecipient = typeof campaignRecipients.$inferSelect;
export type Sequence = typeof sequences.$inferSelect;
export type SequenceStep = typeof sequenceSteps.$inferSelect;
export type SequenceEnrollment = typeof sequenceEnrollments.$inferSelect;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type MailAccount = typeof mailAccounts.$inferSelect;
export type ProspectSearch = typeof prospectSearches.$inferSelect;
export type Prospect = typeof prospects.$inferSelect;
export type Outreach = typeof outreach.$inferSelect;
export type OutreachMessage = typeof outreachMessages.$inferSelect;
export type OutreachExclusion = typeof outreachExclusions.$inferSelect;
export type OutreachTask = typeof outreachTasks.$inferSelect;
export type Deal = typeof deals.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type QuoteLine = typeof quoteLines.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
export type TimeEntry = typeof timeEntries.$inferSelect;
export type SavedView = typeof savedViews.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Tag = typeof tags.$inferSelect;
export type TagAssignment = typeof tagAssignments.$inferSelect;
export type RecurringInvoice = typeof recurringInvoices.$inferSelect;
export type RecurringInvoiceLine = typeof recurringInvoiceLines.$inferSelect;
export type EmailMessage = typeof emailMessages.$inferSelect;
export type CustomFieldDefinition = typeof customFieldDefinitions.$inferSelect;
export type Pipeline = typeof pipelines.$inferSelect;
export type PipelineStage = typeof pipelineStages.$inferSelect;
export type Attachment = typeof attachments.$inferSelect;
export type LineItemTemplate = typeof lineItemTemplates.$inferSelect;
export type ExternalCalendar = typeof externalCalendars.$inferSelect;
export type WorkspaceInvite = typeof workspaceInvites.$inferSelect;
export type WorkspaceSubscription = typeof workspaceSubscriptions.$inferSelect;
export type Meeting = typeof meetings.$inferSelect;
export type MeetingAttendee = typeof meetingAttendees.$inferSelect;
export type Automation = typeof automations.$inferSelect;
export type AutomationRun = typeof automationRuns.$inferSelect;
export type LeadForm = typeof leadForms.$inferSelect;
export type LeadSubmission = typeof leadSubmissions.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type WebhookEndpoint = typeof webhookEndpoints.$inferSelect;
export type WebhookDelivery = typeof webhookDeliveries.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type TicketMessage = typeof ticketMessages.$inferSelect;
export type KbArticle = typeof kbArticles.$inferSelect;
