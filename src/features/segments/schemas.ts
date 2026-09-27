import { z } from "zod";

// A segment is a list of rules over contacts. Each rule is a {field, op,
// value} triple; the field decides which operators and value shape make
// sense, which is enforced in `segmentRuleSchema` below.
export const SEGMENT_FIELDS = [
  "tag",
  "industry",
  "country",
  "city",
  "job_title",
  "deal_stage",
  "is_customer",
  "revenue_min",
  "created_within_days",
  "inactive_days",
  "opened_campaign",
  "clicked_campaign",
] as const;

export type SegmentField = (typeof SEGMENT_FIELDS)[number];

export const SEGMENT_OPS = [
  "is",
  "is_not",
  "contains",
  "has",
  "not_has",
  "gte",
  "lte",
] as const;

export type SegmentOp = (typeof SEGMENT_OPS)[number];

type FieldMeta = {
  label: string;
  group: "Profile" | "Business" | "Behaviour";
  ops: SegmentOp[];
  // How the value is entered in the rule builder.
  input: "text" | "number" | "tag" | "deal_stage" | "boolean" | "country";
  hint?: string;
};

export const SEGMENT_FIELD_META: Record<SegmentField, FieldMeta> = {
  tag: {
    label: "Tag",
    group: "Profile",
    ops: ["has", "not_has"],
    input: "tag",
  },
  industry: {
    label: "Industry",
    group: "Profile",
    ops: ["is", "is_not", "contains"],
    input: "text",
    hint: "From the contact's company.",
  },
  country: {
    label: "Country",
    group: "Profile",
    ops: ["is", "is_not"],
    input: "country",
    hint: "Contact's country, or their company's when the contact has none.",
  },
  city: {
    label: "City",
    group: "Profile",
    ops: ["is", "contains"],
    input: "text",
  },
  job_title: {
    label: "Job title",
    group: "Profile",
    ops: ["contains"],
    input: "text",
    hint: "Matches both the title and role field.",
  },
  deal_stage: {
    label: "Deal in stage",
    group: "Business",
    ops: ["has", "not_has"],
    input: "deal_stage",
  },
  is_customer: {
    label: "Is a customer",
    group: "Business",
    ops: ["is"],
    input: "boolean",
    hint: "Has at least one paid invoice.",
  },
  revenue_min: {
    label: "Revenue (€) at least",
    group: "Business",
    ops: ["gte"],
    input: "number",
    hint: "Total of all paid invoices.",
  },
  created_within_days: {
    label: "Added in the last (days)",
    group: "Behaviour",
    ops: ["lte"],
    input: "number",
  },
  inactive_days: {
    label: "No email contact for (days)",
    group: "Behaviour",
    ops: ["gte"],
    input: "number",
    hint: "Counts mail in both directions.",
  },
  opened_campaign: {
    label: "Opened a campaign",
    group: "Behaviour",
    ops: ["is"],
    input: "boolean",
  },
  clicked_campaign: {
    label: "Clicked in a campaign",
    group: "Behaviour",
    ops: ["is"],
    input: "boolean",
  },
};

export const OP_LABELS: Record<SegmentOp, string> = {
  is: "is",
  is_not: "is not",
  contains: "contains",
  has: "has",
  not_has: "does not have",
  gte: "at least",
  lte: "at most",
};

export const DEAL_STAGES = [
  "new",
  "qualified",
  "proposal",
  "won",
  "lost",
] as const;

export const segmentRuleSchema = z
  .object({
    field: z.enum(SEGMENT_FIELDS),
    op: z.enum(SEGMENT_OPS),
    value: z.string().trim().max(200),
  })
  .refine((r) => SEGMENT_FIELD_META[r.field].ops.includes(r.op), {
    message: "Operator not valid for this field",
    path: ["op"],
  })
  .refine(
    (r) => {
      const { input } = SEGMENT_FIELD_META[r.field];
      if (input === "number") return /^\d+(\.\d+)?$/.test(r.value);
      if (input === "boolean") return r.value === "true" || r.value === "false";
      if (input === "tag") return z.uuid().safeParse(r.value).success;
      if (input === "deal_stage") {
        return (DEAL_STAGES as readonly string[]).includes(r.value);
      }
      return r.value.length > 0;
    },
    { message: "Invalid value for this field", path: ["value"] },
  );

export type SegmentRule = z.infer<typeof segmentRuleSchema>;

export const segmentFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  description: z.string().trim().max(500),
  match: z.enum(["all", "any"]),
  rules: z.array(segmentRuleSchema).max(20),
});

export type SegmentFormValues = z.output<typeof segmentFormSchema>;

export const updateSegmentSchema = segmentFormSchema.extend({ id: z.uuid() });

export const idSchema = z.object({ id: z.uuid() });

export const previewSegmentSchema = z.object({
  match: z.enum(["all", "any"]),
  rules: z.array(segmentRuleSchema).max(20),
});

/**
 * Rules as stored in the database, validated on the way out. Anything that
 * no longer parses (a field we dropped, say) is skipped rather than
 * silently widening the audience.
 */
export function parseRules(value: unknown): SegmentRule[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((rule) => {
    const parsed = segmentRuleSchema.safeParse(rule);
    return parsed.success ? [parsed.data] : [];
  });
}
