"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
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
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { createLeadAction } from "@/features/leads/actions";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  newLeadSchema,
  type NewLeadValues,
} from "@/features/leads/schemas";

const empty: NewLeadValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  companyId: "",
  source: "",
  status: "new",
};

export function NewLeadDialog({
  companies,
  children,
}: {
  companies: CompanyOption[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const form = useForm<NewLeadValues>({
    resolver: zodResolver(newLeadSchema),
    defaultValues: empty,
  });

  useEffect(() => {
    if (open) form.reset(empty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const create = useAction(createLeadAction, {
    onSuccess() {
      toast.success("Lead added");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const onSubmit = form.handleSubmit((values) => create.execute(values));
  const { errors } = form.formState;
  const companyId = form.watch("companyId");
  const status = form.watch("status");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New lead</DialogTitle>
          <DialogDescription>
            A lead is a contact you still have to follow up. Convert them to
            a deal once they qualify.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field data-invalid={!!errors.firstName}>
                <FieldLabel htmlFor="lead-firstName">First name *</FieldLabel>
                <Input
                  id="lead-firstName"
                  autoFocus
                  {...form.register("firstName")}
                />
                <FieldError>{errors.firstName?.message}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="lead-lastName">Last name</FieldLabel>
                <Input id="lead-lastName" {...form.register("lastName")} />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field data-invalid={!!errors.email}>
                <FieldLabel htmlFor="lead-email">Email</FieldLabel>
                <Input
                  id="lead-email"
                  type="email"
                  {...form.register("email")}
                />
                <FieldError>{errors.email?.message}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="lead-phone">Phone</FieldLabel>
                <Input
                  id="lead-phone"
                  type="tel"
                  {...form.register("phone")}
                />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="lead-companyId">Company</FieldLabel>
              <CompanyCombobox
                id="lead-companyId"
                companies={companies}
                value={companyId || null}
                onChange={(v) =>
                  form.setValue("companyId", v ?? "", { shouldDirty: true })
                }
              />
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="lead-source">Source</FieldLabel>
                <Input
                  id="lead-source"
                  placeholder="e.g. referral, trade fair"
                  {...form.register("source")}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="lead-status">Status</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(v) =>
                    form.setValue(
                      "status",
                      (v as NewLeadValues["status"]) ?? "new",
                    )
                  }
                >
                  <SelectTrigger id="lead-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LEAD_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {LEAD_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
          </FieldGroup>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={create.isExecuting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isExecuting}>
              {create.isExecuting ? "Saving…" : "Add lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
