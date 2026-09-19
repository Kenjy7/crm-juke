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
  defaultVatRate: numeric({ precision: 5, scale: 2 }).notNull().default("21.00"),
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
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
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
    valueCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    currency: char({ length: 3 }).notNull().default("EUR"),
    stage: dealStage().notNull().default("new"),
    // Custom pipeline + stage. Nullable for backward compat — populated by
    // migration for existing deals; new deals get the default pipeline.
    pipelineId: uuid(),
    stageId: uuid(),
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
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
    subtotalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    vatCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    totalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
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
    hourlyRateCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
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
    subtotalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    vatCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    totalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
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
  (t) => [
    index().on(t.workspaceId, t.userId, t.entity),
  ],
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
    subtotalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    vatCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
    totalCents: bigint({ mode: "bigint" }).notNull().default(sql`0`),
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
    events: text().array().notNull().default(sql`'{}'::text[]`),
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
    payload: jsonb()
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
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
  (t) => [
    index().on(t.meetingId),
    index().on(t.workspaceId),
  ],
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
  (t) => [
    index().on(t.pipelineId, t.position),
    index().on(t.workspaceId),
  ],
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
    toEmails: text().array().notNull().default(sql`'{}'::text[]`),
    ccEmails: text().array().notNull().default(sql`'{}'::text[]`),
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

export type Workspace = typeof workspaces.$inferSelect;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type MailAccount = typeof mailAccounts.$inferSelect;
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
export type WorkspaceSubscription =
  typeof workspaceSubscriptions.$inferSelect;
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
