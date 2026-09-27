"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, Users } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createSegmentAction,
  previewSegmentAction,
  updateSegmentAction,
} from "@/features/segments/actions";
import {
  DEAL_STAGES,
  OP_LABELS,
  SEGMENT_FIELDS,
  SEGMENT_FIELD_META,
  type SegmentField,
  type SegmentFormValues,
  type SegmentOp,
  segmentFormSchema,
} from "@/features/segments/schemas";
import type { Segment, Tag } from "@/lib/db/schema";

type Props = {
  tags: Pick<Tag, "id" | "name">[];
  children: React.ReactNode;
} & ({ mode: "create" } | { mode: "edit"; segment: Segment });

const DEAL_STAGE_LABELS: Record<string, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  won: "Won",
  lost: "Lost",
};

function defaultValueFor(field: SegmentField, tags: Props["tags"]): string {
  const { input } = SEGMENT_FIELD_META[field];
  if (input === "boolean") return "true";
  if (input === "number") return "30";
  if (input === "tag") return tags[0]?.id ?? "";
  if (input === "deal_stage") return "won";
  return "";
}

function buildDefaults(props: Props): SegmentFormValues {
  if (props.mode === "edit") {
    return {
      name: props.segment.name,
      description: props.segment.description ?? "",
      match: props.segment.match,
      rules: props.segment.rules as SegmentFormValues["rules"],
    };
  }
  return { name: "", description: "", match: "all", rules: [] };
}

export function SegmentFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const form = useForm<SegmentFormValues>({
    resolver: zodResolver(segmentFormSchema),
    defaultValues: buildDefaults(props),
  });

  const rules = useFieldArray({ control: form.control, name: "rules" });

  const create = useAction(createSegmentAction, {
    onSuccess() {
      toast.success("Segment created");
      setOpen(false);
      form.reset(buildDefaults(props));
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateSegmentAction, {
    onSuccess() {
      toast.success("Segment updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const preview = useAction(previewSegmentAction);

  const watchedRules = form.watch("rules");
  const match = form.watch("match");

  // Recount whenever the rules settle — a segment you can't see the size of
  // is a segment you don't trust.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const parsed = segmentFormSchema.shape.rules.safeParse(watchedRules);
      if (!parsed.success) return;
      preview.execute({ match, rules: parsed.data });
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, match, JSON.stringify(watchedRules)]);

  const { errors } = form.formState;
  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.segment.id });
    } else {
      create.execute(values);
    }
  });

  const count = preview.result?.data?.count;
  const sample = preview.result?.data?.sample ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={props.children as React.ReactElement} />
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit segment" : "New segment"}
          </DialogTitle>
          <DialogDescription>
            A segment is a live list: contacts move in and out as your data
            changes.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="segment-name">Name</FieldLabel>
                <Input
                  id="segment-name"
                  placeholder="e.g. Active customers in retail"
                  {...form.register("name")}
                />
                <FieldError>{errors.name?.message}</FieldError>
              </Field>

              <Field>
                <FieldLabel htmlFor="segment-match">Match</FieldLabel>
                <Select
                  value={match}
                  onValueChange={(v) =>
                    form.setValue("match", v as "all" | "any", {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="segment-match">
                    <SelectValue>
                      {(v) =>
                        v === "any"
                          ? "Any rule may match"
                          : "All rules must match"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All rules must match</SelectItem>
                    <SelectItem value="any">Any rule may match</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="segment-description">Description</FieldLabel>
              <Textarea
                id="segment-description"
                rows={2}
                {...form.register("description")}
              />
            </Field>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <FieldLabel>Rules</FieldLabel>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    rules.append({
                      field: "tag",
                      op: "has",
                      value: defaultValueFor("tag", props.tags),
                    })
                  }
                >
                  <Plus className="size-4" />
                  Add rule
                </Button>
              </div>

              {rules.fields.length === 0 && (
                <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-sm">
                  No rules yet — this segment is everyone you&apos;re allowed
                  to email.
                </p>
              )}

              {rules.fields.map((row, index) => {
                const field = watchedRules[index]?.field ?? "tag";
                const meta = SEGMENT_FIELD_META[field];
                return (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 items-start gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,140px)_minmax(0,1fr)_auto]"
                  >
                    <Select
                      value={field}
                      onValueChange={(v) => {
                        const next = v as SegmentField;
                        form.setValue(`rules.${index}.field`, next, {
                          shouldDirty: true,
                        });
                        form.setValue(
                          `rules.${index}.op`,
                          SEGMENT_FIELD_META[next].ops[0]!,
                          { shouldDirty: true },
                        );
                        form.setValue(
                          `rules.${index}.value`,
                          defaultValueFor(next, props.tags),
                          { shouldDirty: true },
                        );
                      }}
                    >
                      <SelectTrigger aria-label="Field">
                        <SelectValue>
                          {(v: SegmentField) =>
                            SEGMENT_FIELD_META[v]?.label ?? v
                          }
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {SEGMENT_FIELDS.map((f) => (
                          <SelectItem key={f} value={f}>
                            {SEGMENT_FIELD_META[f].label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={watchedRules[index]?.op ?? meta.ops[0]}
                      onValueChange={(v) =>
                        form.setValue(
                          `rules.${index}.op`,
                          v as (typeof meta.ops)[number],
                          { shouldDirty: true },
                        )
                      }
                    >
                      <SelectTrigger aria-label="Operator">
                        <SelectValue>
                          {(v: SegmentOp) => OP_LABELS[v] ?? v}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {meta.ops.map((op) => (
                          <SelectItem key={op} value={op}>
                            {OP_LABELS[op]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {meta.input === "tag" ? (
                      <Select
                        value={watchedRules[index]?.value ?? ""}
                        onValueChange={(v) =>
                          form.setValue(`rules.${index}.value`, v ?? "", {
                            shouldDirty: true,
                          })
                        }
                      >
                        <SelectTrigger aria-label="Tag">
                          <SelectValue placeholder="Pick a tag">
                            {(v: string) =>
                              props.tags.find((t) => t.id === v)?.name ??
                              "Pick a tag"
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {props.tags.map((t) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : meta.input === "deal_stage" ? (
                      <Select
                        value={watchedRules[index]?.value ?? "won"}
                        onValueChange={(v) =>
                          form.setValue(`rules.${index}.value`, v ?? "", {
                            shouldDirty: true,
                          })
                        }
                      >
                        <SelectTrigger aria-label="Stage">
                          <SelectValue>
                            {(v: string) => DEAL_STAGE_LABELS[v] ?? v}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {DEAL_STAGES.map((s) => (
                            <SelectItem key={s} value={s}>
                              {DEAL_STAGE_LABELS[s]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : meta.input === "boolean" ? (
                      <Select
                        value={watchedRules[index]?.value ?? "true"}
                        onValueChange={(v) =>
                          form.setValue(`rules.${index}.value`, v ?? "", {
                            shouldDirty: true,
                          })
                        }
                      >
                        <SelectTrigger aria-label="Value">
                          <SelectValue>
                            {(v: string) => (v === "false" ? "No" : "Yes")}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="true">Yes</SelectItem>
                          <SelectItem value="false">No</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        aria-label="Value"
                        inputMode={meta.input === "number" ? "numeric" : "text"}
                        placeholder={
                          meta.input === "country" ? "BE" : "Type a value"
                        }
                        {...form.register(`rules.${index}.value`)}
                      />
                    )}

                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => rules.remove(index)}
                      aria-label="Remove rule"
                    >
                      <Trash2 className="size-4" />
                    </Button>

                    {meta.hint && (
                      <p className="text-muted-foreground col-span-full text-xs">
                        {meta.hint}
                      </p>
                    )}
                  </div>
                );
              })}

              <FieldError>{errors.rules?.message}</FieldError>
            </div>

            <div className="bg-muted/40 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2 text-sm">
              <Users className="text-muted-foreground size-4" />
              <span className="font-medium">
                {preview.isExecuting
                  ? "Counting…"
                  : count === undefined
                    ? "—"
                    : `${count} contact${count === 1 ? "" : "s"}`}
              </span>
              {sample.length > 0 && (
                <span className="text-muted-foreground truncate">
                  e.g.{" "}
                  {sample
                    .map((s) => [s.firstName, s.lastName].filter(Boolean).join(" "))
                    .join(", ")}
                </span>
              )}
            </div>
            <FieldDescription>
              Contacts without an email address, and anyone who unsubscribed,
              are always left out.
            </FieldDescription>
          </FieldGroup>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {props.mode === "edit" ? "Save segment" : "Create segment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
