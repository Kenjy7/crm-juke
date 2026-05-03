"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { DatePicker } from "@/components/app/date-picker";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { DealCombobox } from "@/features/deals/components/deal-combobox";
import type { DealSelectOption } from "@/features/deals/queries";
import { MemberCombobox } from "@/features/members/components/member-combobox";
import type { MemberSelectOption } from "@/features/members/queries";
import {
  createTaskAction,
  updateTaskAction,
} from "@/features/tasks/actions";
import {
  TASK_RECURRENCES,
  taskFormSchema,
  type TaskFormValues,
  type TaskRecurrence,
  type TaskRelatedType,
} from "@/features/tasks/schemas";
import type { Task } from "@/lib/db/schema";

type Props = {
  mode: "create" | "edit";
  task?: Task;
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  deals: DealSelectOption[];
  members: MemberSelectOption[];
  defaults?: { relatedType: TaskRelatedType; relatedId: string };
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const RECURRENCE_LABELS: Record<TaskRecurrence, string> = {
  none: "Don't repeat",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

const empty: TaskFormValues = {
  title: "",
  description: "",
  dueDate: "",
  assigneeId: "",
  recurrence: "none",
  recurrenceUntil: "",
  relatedType: "deal",
  relatedId: "",
};

function defaultsFromTask(t: Task): TaskFormValues {
  return {
    title: t.title,
    description: t.description ?? "",
    dueDate: t.dueDate ?? "",
    assigneeId: t.assigneeId ?? "",
    recurrence: t.recurrence,
    recurrenceUntil: t.recurrenceUntil ?? "",
    relatedType: t.dealId
      ? "deal"
      : t.contactId
        ? "contact"
        : "company",
    relatedId: t.dealId ?? t.contactId ?? t.companyId ?? "",
  };
}

export function TaskFormDialog({
  mode,
  task,
  companies,
  contacts,
  deals,
  members,
  defaults,
  children,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const initial =
    mode === "edit" && task
      ? defaultsFromTask(task)
      : { ...empty, ...defaults };

  const form = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    defaultValues: initial,
  });

  useEffect(() => {
    if (open) form.reset(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  const create = useAction(createTaskAction, {
    onSuccess() {
      toast.success("Task created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateTaskAction, {
    onSuccess() {
      toast.success("Task updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && task) {
      update.execute({ ...values, id: task.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const relatedType = form.watch("relatedType");
  const relatedId = form.watch("relatedId");
  const dueDate = form.watch("dueDate");
  const assigneeId = form.watch("assigneeId");
  const recurrence = form.watch("recurrence");
  const recurrenceUntil = form.watch("recurrenceUntil");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && (
        <DialogTrigger render={children as React.ReactElement} />
      )}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New task" : "Edit task"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Create a new task linked to a deal, contact, or company."
              : "Update this task's details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">Title *</FieldLabel>
              <Input id="title" autoFocus {...form.register("title")} />
              <FieldError>{errors.title?.message}</FieldError>
            </Field>

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={3}
                {...form.register("description")}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field data-invalid={!!errors.dueDate}>
                <FieldLabel htmlFor="dueDate">Due date</FieldLabel>
                <DatePicker
                  id="dueDate"
                  value={dueDate}
                  onChange={(v) =>
                    form.setValue("dueDate", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.dueDate?.message}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="recurrence">Repeat</FieldLabel>
                <Select
                  value={recurrence}
                  onValueChange={(v) =>
                    form.setValue("recurrence", v as TaskRecurrence, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="recurrence">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_RECURRENCES.map((r) => (
                      <SelectItem key={r} value={r}>
                        {RECURRENCE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {recurrence !== "none" && (
              <Field data-invalid={!!errors.recurrenceUntil}>
                <FieldLabel htmlFor="recurrenceUntil">Repeat until</FieldLabel>
                <DatePicker
                  id="recurrenceUntil"
                  value={recurrenceUntil}
                  onChange={(v) =>
                    form.setValue("recurrenceUntil", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.recurrenceUntil?.message}</FieldError>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="assigneeId">Assignee</FieldLabel>
              <MemberCombobox
                id="assigneeId"
                members={members}
                value={assigneeId || null}
                onChange={(v) =>
                  form.setValue("assigneeId", v ?? "", { shouldDirty: true })
                }
              />
            </Field>

            <Field data-invalid={!!errors.relatedId}>
              <FieldLabel>Linked to</FieldLabel>
              <Tabs
                value={relatedType}
                onValueChange={(v) => {
                  form.setValue("relatedType", v as TaskRelatedType);
                  form.setValue("relatedId", "");
                }}
              >
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="deal">Deal</TabsTrigger>
                  <TabsTrigger value="contact">Contact</TabsTrigger>
                  <TabsTrigger value="company">Company</TabsTrigger>
                </TabsList>
              </Tabs>
              <div className="mt-2">
                {relatedType === "deal" && (
                  <DealCombobox
                    deals={deals}
                    value={relatedId || null}
                    onChange={(v) =>
                      form.setValue("relatedId", v ?? "", {
                        shouldValidate: true,
                      })
                    }
                  />
                )}
                {relatedType === "contact" && (
                  <ContactCombobox
                    contacts={contacts}
                    value={relatedId || null}
                    onChange={(v) =>
                      form.setValue("relatedId", v ?? "", {
                        shouldValidate: true,
                      })
                    }
                  />
                )}
                {relatedType === "company" && (
                  <CompanyCombobox
                    companies={companies}
                    value={relatedId || null}
                    onChange={(v) =>
                      form.setValue("relatedId", v ?? "", {
                        shouldValidate: true,
                      })
                    }
                  />
                )}
              </div>
              <FieldError>{errors.relatedId?.message}</FieldError>
            </Field>
          </FieldGroup>

          <DialogFooter className="mt-6">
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
                : mode === "create"
                  ? "Create task"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
