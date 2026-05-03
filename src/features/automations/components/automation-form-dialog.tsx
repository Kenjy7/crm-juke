"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  createAutomationAction,
  updateAutomationAction,
} from "@/features/automations/actions";
import {
  ACTION_LABELS,
  ACTION_TYPES,
  AUTOMATION_TRIGGERS,
  type AutomationFormValues,
  type AutomationTrigger,
  TRIGGER_LABELS,
  automationFormSchema,
} from "@/features/automations/schemas";
import type { Automation } from "@/lib/db/schema";

type Props =
  | { mode: "create"; children: React.ReactNode }
  | { mode: "edit"; automation: Automation; children: React.ReactNode };

const STAGE_KIND_LABELS: Record<string, string> = {
  any: "Any stage change",
  open: "Moves to an open stage",
  won: "Marked as Won",
  lost: "Marked as Lost",
};

function defaultActionConfig(type: (typeof ACTION_TYPES)[number]) {
  if (type === "create_task") {
    return {
      type: "create_task" as const,
      config: {
        titleTemplate: "Follow up on {{deal_title}}",
        description: "",
        dueInDays: 3,
        assignSelf: false,
      },
    };
  }
  if (type === "send_notification") {
    return {
      type: "send_notification" as const,
      config: {
        titleTemplate: "Deal {{deal_title}} updated",
        bodyTemplate: "",
      },
    };
  }
  return {
    type: "set_deal_close_reason" as const,
    config: { reason: "" },
  };
}

function buildDefaults(props: Props): AutomationFormValues {
  if (props.mode === "edit") {
    const a = props.automation;
    const triggerConfig = (a.triggerConfig ?? {}) as { stageKind?: string };
    return {
      name: a.name,
      description: a.description ?? "",
      trigger: a.trigger,
      triggerStageKind:
        (triggerConfig.stageKind as "any" | "open" | "won" | "lost") ?? "any",
      enabled: a.enabled,
      actions: (a.actions ?? []) as AutomationFormValues["actions"],
    };
  }
  return {
    name: "",
    description: "",
    trigger: "deal_won",
    triggerStageKind: "won",
    enabled: true,
    actions: [defaultActionConfig("create_task")],
  };
}

export function AutomationFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const form = useForm<AutomationFormValues>({
    resolver: zodResolver(automationFormSchema),
    defaultValues: buildDefaults(props),
  });

  const fields = useFieldArray({ control: form.control, name: "actions" });

  const create = useAction(createAutomationAction, {
    onSuccess() {
      toast.success("Automation created");
      setOpen(false);
      form.reset(buildDefaults(props));
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateAutomationAction, {
    onSuccess() {
      toast.success("Automation updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;
  const { errors } = form.formState;
  const trigger = form.watch("trigger");
  const triggerStageKind = form.watch("triggerStageKind");
  const enabled = form.watch("enabled");
  const actions = form.watch("actions");

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.automation.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit automation" : "New automation"}
          </DialogTitle>
          <DialogDescription>
            Run actions automatically when a trigger event happens.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                placeholder="e.g. Onboarding tasks on deal won"
                {...form.register("name")}
              />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={2}
                {...form.register("description")}
              />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="trigger">Trigger</FieldLabel>
                <Select
                  value={trigger}
                  onValueChange={(v) =>
                    form.setValue("trigger", v as AutomationTrigger, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="trigger">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AUTOMATION_TRIGGERS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TRIGGER_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {trigger === "deal_stage_changed" && (
                <Field>
                  <FieldLabel htmlFor="triggerStageKind">When</FieldLabel>
                  <Select
                    value={triggerStageKind}
                    onValueChange={(v) =>
                      form.setValue(
                        "triggerStageKind",
                        v as "any" | "open" | "won" | "lost",
                        { shouldDirty: true },
                      )
                    }
                  >
                    <SelectTrigger id="triggerStageKind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(STAGE_KIND_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </div>

            <Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={enabled}
                  onCheckedChange={(v) =>
                    form.setValue("enabled", v === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Enabled
              </label>
            </Field>

            <div className="border-t pt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-medium">Actions</h3>
                <Select
                  onValueChange={(v) => {
                    fields.append(
                      defaultActionConfig(v as (typeof ACTION_TYPES)[number]),
                    );
                  }}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="+ Add action" />
                  </SelectTrigger>
                  <SelectContent>
                    {ACTION_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {ACTION_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <FieldDescription>
                Templates support <code>{`{{deal_title}}`}</code>,{" "}
                <code>{`{{from_stage}}`}</code>,{" "}
                <code>{`{{to_stage}}`}</code>,{" "}
                <code>{`{{invoice_number}}`}</code>.
              </FieldDescription>

              <div className="mt-3 space-y-3">
                {fields.fields.map((field, index) => {
                  const action = actions?.[index];
                  if (!action) return null;
                  return (
                    <div
                      key={field.id}
                      className="border-border/60 rounded-md border p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium">
                          {ACTION_LABELS[
                            action.type as (typeof ACTION_TYPES)[number]
                          ] ?? action.type}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => fields.remove(index)}
                          disabled={fields.fields.length === 1}
                          aria-label="Remove action"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                      {action.type === "create_task" && (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <Field>
                            <FieldLabel htmlFor={`a-${index}-title`}>
                              Title
                            </FieldLabel>
                            <Input
                              id={`a-${index}-title`}
                              {...form.register(
                                `actions.${index}.config.titleTemplate`,
                              )}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`a-${index}-due`}>
                              Due in (days)
                            </FieldLabel>
                            <Input
                              id={`a-${index}-due`}
                              type="number"
                              min={0}
                              max={365}
                              {...form.register(
                                `actions.${index}.config.dueInDays`,
                                { valueAsNumber: true },
                              )}
                            />
                          </Field>
                          <Field className="sm:col-span-2">
                            <FieldLabel htmlFor={`a-${index}-desc`}>
                              Description
                            </FieldLabel>
                            <Textarea
                              id={`a-${index}-desc`}
                              rows={2}
                              {...form.register(
                                `actions.${index}.config.description`,
                              )}
                            />
                          </Field>
                        </div>
                      )}
                      {action.type === "send_notification" && (
                        <div className="space-y-3">
                          <Field>
                            <FieldLabel htmlFor={`a-${index}-ntitle`}>
                              Notification title
                            </FieldLabel>
                            <Input
                              id={`a-${index}-ntitle`}
                              {...form.register(
                                `actions.${index}.config.titleTemplate`,
                              )}
                            />
                          </Field>
                          <Field>
                            <FieldLabel htmlFor={`a-${index}-nbody`}>
                              Body
                            </FieldLabel>
                            <Textarea
                              id={`a-${index}-nbody`}
                              rows={2}
                              {...form.register(
                                `actions.${index}.config.bodyTemplate`,
                              )}
                            />
                          </Field>
                        </div>
                      )}
                      {action.type === "set_deal_close_reason" && (
                        <Field>
                          <FieldLabel htmlFor={`a-${index}-reason`}>
                            Close reason
                          </FieldLabel>
                          <Input
                            id={`a-${index}-reason`}
                            placeholder="Best price"
                            {...form.register(
                              `actions.${index}.config.reason`,
                            )}
                          />
                        </Field>
                      )}
                    </div>
                  );
                })}
              </div>
              {errors.actions && (
                <p className="text-destructive mt-2 text-xs">
                  {errors.actions.message ??
                    "Each action needs valid configuration."}
                </p>
              )}
            </div>
          </FieldGroup>

          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving…"
                : props.mode === "edit"
                  ? "Save"
                  : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
