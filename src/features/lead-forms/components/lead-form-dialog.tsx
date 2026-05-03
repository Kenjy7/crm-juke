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
  createLeadFormAction,
  updateLeadFormAction,
} from "@/features/lead-forms/actions";
import {
  DEFAULT_FIELDS,
  FIELD_LABELS,
  LEAD_FORM_FIELDS,
  type LeadFormField,
  type LeadFormValues,
  leadFormSchema,
} from "@/features/lead-forms/schemas";
import type { LeadForm } from "@/lib/db/schema";

type Props =
  | { mode: "create"; children: React.ReactNode }
  | { mode: "edit"; form: LeadForm; children: React.ReactNode };

function buildDefaults(props: Props): LeadFormValues {
  if (props.mode === "edit") {
    const f = props.form;
    return {
      name: f.name,
      slug: f.slug,
      description: f.description ?? "",
      successMessage: f.successMessage,
      redirectUrl: f.redirectUrl ?? "",
      fields: (f.fields ?? []) as LeadFormValues["fields"],
      createDeal: f.createDeal,
      enabled: f.enabled,
    };
  }
  return {
    name: "",
    slug: "",
    description: "",
    successMessage: "Thanks — we'll be in touch.",
    redirectUrl: "",
    fields: DEFAULT_FIELDS,
    createDeal: false,
    enabled: true,
  };
}

export function LeadFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const form = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: buildDefaults(props),
  });

  const fields = useFieldArray({ control: form.control, name: "fields" });
  const { errors } = form.formState;
  const enabled = form.watch("enabled");
  const createDeal = form.watch("createDeal");
  const watched = form.watch("fields");

  const create = useAction(createLeadFormAction, {
    onSuccess() {
      toast.success("Form created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateLeadFormAction, {
    onSuccess() {
      toast.success("Form updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.form.id });
    } else {
      create.execute(values);
    }
  });

  const usedKeys = new Set(watched?.map((f) => f.key) ?? []);
  const remainingFields = LEAD_FORM_FIELDS.filter((k) => !usedKeys.has(k));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit form" : "New lead form"}
          </DialogTitle>
          <DialogDescription>
            Capture leads from your website — submissions become contacts in
            your CRM.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="name">Name</FieldLabel>
                <Input id="name" {...form.register("name")} />
                <FieldError>{errors.name?.message}</FieldError>
              </Field>
              <Field data-invalid={!!errors.slug}>
                <FieldLabel htmlFor="slug">Slug</FieldLabel>
                <Input
                  id="slug"
                  placeholder="contact-us"
                  {...form.register("slug")}
                />
                <FieldDescription>
                  Used in the public URL: /f/&lt;slug&gt;
                </FieldDescription>
                <FieldError>{errors.slug?.message}</FieldError>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={2}
                {...form.register("description")}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="successMessage">
                Success message
              </FieldLabel>
              <Input
                id="successMessage"
                {...form.register("successMessage")}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="redirectUrl">
                Redirect URL (optional)
              </FieldLabel>
              <Input
                id="redirectUrl"
                placeholder="https://yoursite.com/thanks"
                {...form.register("redirectUrl")}
              />
            </Field>

            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={enabled}
                  onCheckedChange={(v) =>
                    form.setValue("enabled", v === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Enabled (publicly accessible)
              </label>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={createDeal}
                  onCheckedChange={(v) =>
                    form.setValue("createDeal", v === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Also create a deal in &ldquo;New&rdquo; stage
              </label>
            </div>

            <div className="border-t pt-4">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-medium">Fields</h3>
                <Select
                  onValueChange={(v) => {
                    const key = v as LeadFormField;
                    fields.append({
                      key,
                      label: FIELD_LABELS[key],
                      required: false,
                    });
                  }}
                >
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="+ Add field" />
                  </SelectTrigger>
                  <SelectContent>
                    {remainingFields.map((k) => (
                      <SelectItem key={k} value={k}>
                        {FIELD_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                {fields.fields.map((field, index) => (
                  <div
                    key={field.id}
                    className="border-border/60 rounded-md border p-2 flex items-center gap-3"
                  >
                    <span className="text-muted-foreground text-xs w-32 truncate">
                      {FIELD_LABELS[
                        watched?.[index]?.key as LeadFormField
                      ] ?? field.id}
                    </span>
                    <Input
                      className="flex-1"
                      placeholder="Display label"
                      {...form.register(`fields.${index}.label`)}
                    />
                    <label className="flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        className="size-3.5"
                        {...form.register(`fields.${index}.required`)}
                      />
                      Required
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => fields.remove(index)}
                      aria-label="Remove field"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
                {fields.fields.length === 0 && (
                  <p className="text-muted-foreground text-sm">
                    No fields yet — add at least one above.
                  </p>
                )}
              </div>
              {errors.fields && (
                <p className="text-destructive mt-2 text-xs">
                  {errors.fields.message ?? "Add at least one field."}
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

export function NewLeadFormTrigger() {
  return (
    <LeadFormDialog mode="create">
      <Button>
        <Plus className="size-4" />
        New form
      </Button>
    </LeadFormDialog>
  );
}
