"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
  createDefinitionAction,
  updateDefinitionAction,
} from "@/features/custom-fields/actions";
import {
  CUSTOM_FIELD_ENTITIES,
  CUSTOM_FIELD_TYPES,
  type CreateDefinitionValues,
  createDefinitionSchema,
  type CustomFieldEntity,
  type CustomFieldType,
} from "@/features/custom-fields/schemas";
import type { CustomFieldDefinition } from "@/lib/db/schema";

const ENTITY_LABELS: Record<CustomFieldEntity, string> = {
  company: "Company",
  contact: "Contact",
  deal: "Deal",
};
const TYPE_LABELS: Record<CustomFieldType, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  boolean: "Yes/No",
  select: "Dropdown",
  url: "URL",
};

type Props =
  | { mode: "create"; defaultEntity?: CustomFieldEntity; children: React.ReactNode }
  | {
      mode: "edit";
      definition: CustomFieldDefinition;
      children: React.ReactNode;
    };

export function DefinitionFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const defaultValues: CreateDefinitionValues =
    props.mode === "edit"
      ? {
          entity: props.definition.entity,
          key: props.definition.key,
          label: props.definition.label,
          type: props.definition.type,
          required: props.definition.required,
          options: (props.definition.options ?? []).join("\n"),
          position: props.definition.position,
        }
      : {
          entity: props.defaultEntity ?? "contact",
          key: "",
          label: "",
          type: "text",
          required: false,
          options: "",
          position: 0,
        };

  const form = useForm<CreateDefinitionValues>({
    resolver: zodResolver(createDefinitionSchema),
    defaultValues,
  });
  const { errors } = form.formState;
  const entity = form.watch("entity");
  const type = form.watch("type");
  const required = form.watch("required");

  const create = useAction(createDefinitionAction, {
    onSuccess() {
      toast.success("Field created");
      setOpen(false);
      form.reset({
        entity: defaultValues.entity,
        key: "",
        label: "",
        type: "text",
        required: false,
        options: "",
        position: 0,
      });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateDefinitionAction, {
    onSuccess() {
      toast.success("Field updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.definition.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit field" : "New custom field"}
          </DialogTitle>
          <DialogDescription>
            Add structured fields to companies, contacts, or deals.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="entity">Entity</FieldLabel>
                <Select
                  value={entity}
                  onValueChange={(v) =>
                    form.setValue("entity", v as CustomFieldEntity, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="entity">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CUSTOM_FIELD_ENTITIES.map((e) => (
                      <SelectItem key={e} value={e}>
                        {ENTITY_LABELS[e]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="type">Type</FieldLabel>
                <Select
                  value={type}
                  onValueChange={(v) =>
                    form.setValue("type", v as CustomFieldType, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CUSTOM_FIELD_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TYPE_LABELS[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field data-invalid={!!errors.label}>
              <FieldLabel htmlFor="label">Label</FieldLabel>
              <Input
                id="label"
                placeholder="e.g. Lead source"
                {...form.register("label")}
              />
              <FieldError>{errors.label?.message}</FieldError>
            </Field>

            <Field data-invalid={!!errors.key}>
              <FieldLabel htmlFor="key">Key</FieldLabel>
              <Input
                id="key"
                placeholder="lead_source"
                {...form.register("key")}
              />
              <FieldDescription>
                Stable identifier used in the database. Lowercase, digits, and
                underscores only.
              </FieldDescription>
              <FieldError>{errors.key?.message}</FieldError>
            </Field>

            {type === "select" && (
              <Field data-invalid={!!errors.options}>
                <FieldLabel htmlFor="options">Options</FieldLabel>
                <Textarea
                  id="options"
                  rows={4}
                  placeholder="One option per line"
                  {...form.register("options")}
                />
                <FieldDescription>
                  One option per line, or comma-separated.
                </FieldDescription>
              </Field>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="position">Position</FieldLabel>
                <Input
                  id="position"
                  type="number"
                  min={0}
                  max={1000}
                  {...form.register("position", { valueAsNumber: true })}
                />
              </Field>
              <Field>
                <label className="flex items-center gap-2 pt-7 text-sm">
                  <Checkbox
                    checked={required}
                    onCheckedChange={(v) =>
                      form.setValue("required", v === true, {
                        shouldDirty: true,
                      })
                    }
                  />
                  Required
                </label>
              </Field>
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

export function NewDefinitionTrigger({
  defaultEntity,
}: {
  defaultEntity?: CustomFieldEntity;
}) {
  return (
    <DefinitionFormDialog mode="create" defaultEntity={defaultEntity}>
      <Button size="sm" variant="outline">
        <Plus className="size-4" />
        Add field
      </Button>
    </DefinitionFormDialog>
  );
}
