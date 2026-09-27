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
  FieldLegend,
  FieldSet,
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
import {
  createContactAction,
  updateContactAction,
} from "@/features/contacts/actions";
import {
  contactFormSchema,
  type ContactFormValues,
} from "@/features/contacts/schemas";
import { CustomFieldsSection } from "@/features/custom-fields/components/custom-fields-section";
import { COUNTRIES } from "@/lib/countries";
import type { Contact, CustomFieldDefinition } from "@/lib/db/schema";

const NO_COUNTRY = "__none__";

type Props = {
  mode: "create" | "edit";
  contact?: Contact;
  companies: CompanyOption[];
  customFieldDefinitions?: CustomFieldDefinition[];
  defaultCompanyId?: string | null;
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const empty: ContactFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  role: "",
  linkedinUrl: "",
  companyId: "",
  country: "",
  city: "",
  postalCode: "",
  addressLine1: "",
  addressLine2: "",
  customFields: {},
};

function defaultsFromContact(c: Contact): ContactFormValues {
  return {
    firstName: c.firstName,
    lastName: c.lastName ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    role: c.role ?? c.title ?? "",
    linkedinUrl: c.linkedinUrl ?? "",
    companyId: c.companyId ?? "",
    country: c.country ?? "",
    city: c.city ?? "",
    postalCode: c.postalCode ?? "",
    addressLine1: c.addressLine1 ?? "",
    addressLine2: c.addressLine2 ?? "",
    customFields: (c.customFields as ContactFormValues["customFields"]) ?? {},
  };
}

export function ContactFormDialog({
  mode,
  contact,
  companies,
  customFieldDefinitions = [],
  defaultCompanyId,
  children,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const defaultValues =
    mode === "edit" && contact
      ? defaultsFromContact(contact)
      : { ...empty, companyId: defaultCompanyId ?? "" };

  const form = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (open) form.reset(defaultValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contact?.id, defaultCompanyId]);

  const create = useAction(createContactAction, {
    onSuccess() {
      toast.success("Contact created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateContactAction, {
    onSuccess() {
      toast.success("Contact updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && contact) {
      update.execute({ ...values, id: contact.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const country = form.watch("country");
  const companyId = form.watch("companyId");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger render={children as React.ReactElement} />}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New contact" : "Edit contact"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Create a new contact record."
              : "Update this contact's details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldSet>
            <FieldLegend variant="label">Person</FieldLegend>
            <FieldGroup>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.firstName}>
                  <FieldLabel htmlFor="firstName">First name *</FieldLabel>
                  <Input
                    id="firstName"
                    autoFocus
                    {...form.register("firstName")}
                  />
                  <FieldError>{errors.firstName?.message}</FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="lastName">Last name</FieldLabel>
                  <Input id="lastName" {...form.register("lastName")} />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.email}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    {...form.register("email")}
                  />
                  <FieldError>{errors.email?.message}</FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="phone">Phone</FieldLabel>
                  <Input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    {...form.register("phone")}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="role">Role / title</FieldLabel>
                  <Input
                    id="role"
                    placeholder="e.g. Founder, CTO"
                    {...form.register("role")}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="linkedinUrl">LinkedIn</FieldLabel>
                  <Input
                    id="linkedinUrl"
                    type="url"
                    placeholder="https://linkedin.com/in/…"
                    {...form.register("linkedinUrl")}
                  />
                </Field>
              </div>
            </FieldGroup>
          </FieldSet>

          <FieldSet className="mt-6">
            <FieldLegend variant="label">Company</FieldLegend>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="companyId">Company</FieldLabel>
                <CompanyCombobox
                  id="companyId"
                  companies={companies}
                  value={companyId || null}
                  onChange={(v) =>
                    form.setValue("companyId", v ?? "", {
                      shouldDirty: true,
                    })
                  }
                />
              </Field>
            </FieldGroup>
          </FieldSet>

          <FieldSet className="mt-6">
            <FieldLegend variant="label">Address</FieldLegend>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="addressLine1">Street</FieldLabel>
                <Input id="addressLine1" {...form.register("addressLine1")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="addressLine2">Street (line 2)</FieldLabel>
                <Input id="addressLine2" {...form.register("addressLine2")} />
              </Field>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="postalCode">Postal code</FieldLabel>
                  <Input id="postalCode" {...form.register("postalCode")} />
                </Field>
                <Field className="sm:col-span-2">
                  <FieldLabel htmlFor="city">City</FieldLabel>
                  <Input id="city" {...form.register("city")} />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="country">Country</FieldLabel>
                <Select
                  value={country ? country : NO_COUNTRY}
                  onValueChange={(v) =>
                    form.setValue("country", !v || v === NO_COUNTRY ? "" : v)
                  }
                >
                  <SelectTrigger id="country">
                    <SelectValue placeholder="Select country" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_COUNTRY}>—</SelectItem>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
          </FieldSet>

          {customFieldDefinitions.length > 0 && (
            <FieldSet className="mt-4">
              <FieldLegend>Custom fields</FieldLegend>
              <CustomFieldsSection
                definitions={customFieldDefinitions}
                values={form.watch("customFields") ?? {}}
                onChange={(key, value) => {
                  const current = form.getValues("customFields") ?? {};
                  form.setValue(
                    "customFields",
                    { ...current, [key]: value as never },
                    { shouldDirty: true },
                  );
                }}
              />
            </FieldSet>
          )}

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
                  ? "Create contact"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
