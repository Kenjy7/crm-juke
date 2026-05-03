"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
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
import { Textarea } from "@/components/ui/textarea";
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { DealCombobox } from "@/features/deals/components/deal-combobox";
import type { DealSelectOption } from "@/features/deals/queries";
import {
  createMeetingAction,
  updateMeetingAction,
} from "@/features/meetings/actions";
import {
  type MeetingFormValues,
  meetingFormSchema,
} from "@/features/meetings/schemas";
import type { Meeting, MeetingAttendee } from "@/lib/db/schema";

function localDateTime(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Props =
  | {
      mode: "create";
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      defaultStart?: Date;
      defaultContactId?: string;
      defaultCompanyId?: string;
      defaultDealId?: string;
      children: React.ReactNode;
    }
  | {
      mode: "edit";
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      meeting: Meeting & { attendees: MeetingAttendee[] };
      children: React.ReactNode;
    };

function buildDefaults(
  props: Props,
): MeetingFormValues {
  if (props.mode === "edit") {
    return {
      title: props.meeting.title,
      description: props.meeting.description ?? "",
      location: props.meeting.location ?? "",
      conferenceUrl: props.meeting.conferenceUrl ?? "",
      startsAt: localDateTime(new Date(props.meeting.startsAt)),
      endsAt: localDateTime(new Date(props.meeting.endsAt)),
      allDay: props.meeting.allDay,
      contactId: props.meeting.contactId ?? "",
      companyId: props.meeting.companyId ?? "",
      dealId: props.meeting.dealId ?? "",
      attendeeEmails: props.meeting.attendees
        .filter((a) => a.email)
        .map((a) =>
          a.name ? `${a.name} <${a.email}>` : a.email!,
        )
        .join(", "),
    };
  }
  const start = props.defaultStart ?? new Date();
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  return {
    title: "",
    description: "",
    location: "",
    conferenceUrl: "",
    startsAt: localDateTime(start),
    endsAt: localDateTime(end),
    allDay: false,
    contactId: props.defaultContactId ?? "",
    companyId: props.defaultCompanyId ?? "",
    dealId: props.defaultDealId ?? "",
    attendeeEmails: "",
  };
}

export function MeetingFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const form = useForm<MeetingFormValues>({
    resolver: zodResolver(meetingFormSchema),
    defaultValues: buildDefaults(props),
  });

  const create = useAction(createMeetingAction, {
    onSuccess() {
      toast.success("Meeting created");
      setOpen(false);
      form.reset(buildDefaults(props));
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateMeetingAction, {
    onSuccess() {
      toast.success("Meeting updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;
  const { errors } = form.formState;
  const allDay = form.watch("allDay");
  const contactId = form.watch("contactId");
  const companyId = form.watch("companyId");
  const dealId = form.watch("dealId");

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.meeting.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit meeting" : "New meeting"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">Title</FieldLabel>
              <Input
                id="title"
                placeholder="e.g. Discovery call"
                {...form.register("title")}
              />
              <FieldError>{errors.title?.message}</FieldError>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field data-invalid={!!errors.startsAt}>
                <FieldLabel htmlFor="startsAt">Starts</FieldLabel>
                <Input
                  id="startsAt"
                  type="datetime-local"
                  {...form.register("startsAt")}
                />
              </Field>
              <Field data-invalid={!!errors.endsAt}>
                <FieldLabel htmlFor="endsAt">Ends</FieldLabel>
                <Input
                  id="endsAt"
                  type="datetime-local"
                  {...form.register("endsAt")}
                />
              </Field>
            </div>

            <Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={allDay}
                  onCheckedChange={(v) =>
                    form.setValue("allDay", v === true, { shouldDirty: true })
                  }
                />
                All-day event
              </label>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="location">Location</FieldLabel>
                <Input id="location" {...form.register("location")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="conferenceUrl">Conference URL</FieldLabel>
                <Input
                  id="conferenceUrl"
                  placeholder="https://meet.google.com/..."
                  {...form.register("conferenceUrl")}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="contactId">Contact</FieldLabel>
                <ContactCombobox
                  id="contactId"
                  contacts={props.contacts}
                  value={contactId || null}
                  onChange={(v) =>
                    form.setValue("contactId", v ?? "", { shouldDirty: true })
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="companyId">Company</FieldLabel>
                <CompanyCombobox
                  id="companyId"
                  companies={props.companies}
                  value={companyId || null}
                  onChange={(v) =>
                    form.setValue("companyId", v ?? "", { shouldDirty: true })
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="dealId">Deal</FieldLabel>
                <DealCombobox
                  id="dealId"
                  deals={props.deals}
                  value={dealId || null}
                  onChange={(v) =>
                    form.setValue("dealId", v ?? "", { shouldDirty: true })
                  }
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="attendeeEmails">Attendees</FieldLabel>
              <Textarea
                id="attendeeEmails"
                rows={2}
                placeholder="alice@example.com, Bob &lt;bob@example.com&gt;"
                {...form.register("attendeeEmails")}
              />
              <FieldDescription>
                Comma-separated emails. The contact above is added
                automatically when set.
              </FieldDescription>
            </Field>

            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={4}
                {...form.register("description")}
              />
            </Field>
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
