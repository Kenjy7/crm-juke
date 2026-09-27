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
  createTicketAction,
  updateTicketAction,
} from "@/features/tickets/actions";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  type TicketFormValues,
  type TicketPriority,
  type TicketStatus,
  ticketFormSchema,
} from "@/features/tickets/schemas";
import type { Ticket } from "@/lib/db/schema";

type Props = {
  mode: "create" | "edit";
  ticket?: Ticket;
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  deals: DealSelectOption[];
  members: MemberSelectOption[];
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const empty: TicketFormValues = {
  subject: "",
  description: "",
  status: "open",
  priority: "normal",
  contactId: "",
  companyId: "",
  dealId: "",
  assigneeId: "",
  dueDate: "",
};

function defaultsFromTicket(t: Ticket): TicketFormValues {
  return {
    subject: t.subject,
    description: t.description ?? "",
    status: t.status,
    priority: t.priority,
    contactId: t.contactId ?? "",
    companyId: t.companyId ?? "",
    dealId: t.dealId ?? "",
    assigneeId: t.assigneeId ?? "",
    dueDate: t.dueDate ?? "",
  };
}

export function TicketFormDialog({
  mode,
  ticket,
  companies,
  contacts,
  deals,
  members,
  children,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const initial =
    mode === "edit" && ticket ? defaultsFromTicket(ticket) : empty;

  const form = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: initial,
  });

  useEffect(() => {
    if (open) form.reset(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ticket?.id]);

  const create = useAction(createTicketAction, {
    onSuccess({ data }) {
      toast.success(data ? `Ticket #${data.number} created` : "Ticket created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateTicketAction, {
    onSuccess() {
      toast.success("Ticket updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && ticket) {
      update.execute({ ...values, id: ticket.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const status = form.watch("status");
  const priority = form.watch("priority");
  const contactId = form.watch("contactId");
  const companyId = form.watch("companyId");
  const dealId = form.watch("dealId");
  const assigneeId = form.watch("assigneeId");
  const dueDate = form.watch("dueDate");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger render={children as React.ReactElement} />}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New ticket" : "Edit ticket"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Log a customer question or complaint so it doesn't get lost."
              : "Update this ticket's details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.subject}>
              <FieldLabel htmlFor="subject">Subject *</FieldLabel>
              <Input id="subject" autoFocus {...form.register("subject")} />
              <FieldError>{errors.subject?.message}</FieldError>
            </Field>

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={4}
                placeholder="What is the customer asking?"
                {...form.register("description")}
              />
            </Field>

            <div className="grid grid-cols-2 gap-4">
              <Field>
                <FieldLabel htmlFor="status">Status</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(v) =>
                    form.setValue("status", v as TicketStatus, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TICKET_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {TICKET_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field>
                <FieldLabel htmlFor="priority">Priority</FieldLabel>
                <Select
                  value={priority}
                  onValueChange={(v) =>
                    form.setValue("priority", v as TicketPriority, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TICKET_PRIORITIES.map((p) => (
                      <SelectItem key={p} value={p}>
                        {TICKET_PRIORITY_LABELS[p]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-2 gap-4">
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
            </div>

            <Field>
              <FieldLabel>Contact</FieldLabel>
              <ContactCombobox
                contacts={contacts}
                value={contactId || null}
                onChange={(v) =>
                  form.setValue("contactId", v ?? "", { shouldDirty: true })
                }
              />
            </Field>

            <Field>
              <FieldLabel>Company</FieldLabel>
              <CompanyCombobox
                companies={companies}
                value={companyId || null}
                onChange={(v) =>
                  form.setValue("companyId", v ?? "", { shouldDirty: true })
                }
              />
            </Field>

            <Field>
              <FieldLabel>Deal</FieldLabel>
              <DealCombobox
                deals={deals}
                value={dealId || null}
                onChange={(v) =>
                  form.setValue("dealId", v ?? "", { shouldDirty: true })
                }
              />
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
                  ? "Create ticket"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
