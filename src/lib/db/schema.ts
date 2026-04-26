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
]);

export const quoteStatus = pgEnum("quote_status", [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
]);

export const savedViewEntity = pgEnum("saved_view_entity", [
  "deal",
  "contact",
  "company",
  "quote",
  "task",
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
    ...address,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index().on(t.workspaceId),
    index().on(t.workspaceId, t.deletedAt),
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
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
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
    contactId: uuid().references(() => contacts.id, { onDelete: "set null" }),
    companyId: uuid().references(() => companies.id, { onDelete: "set null" }),
    expectedCloseDate: date(),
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

export type Workspace = typeof workspaces.$inferSelect;
export type WorkspaceMember = typeof workspaceMembers.$inferSelect;
export type Company = typeof companies.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type Deal = typeof deals.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type QuoteLine = typeof quoteLines.$inferSelect;
export type SavedView = typeof savedViews.$inferSelect;
export type Activity = typeof activities.$inferSelect;
