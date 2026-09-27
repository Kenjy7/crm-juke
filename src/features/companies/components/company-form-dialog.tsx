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
  FieldDescription,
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
import { Textarea } from "@/components/ui/textarea";
import {
  createCompanyAction,
  updateCompanyAction,
} from "@/features/companies/actions";
import { VatLookup } from "@/features/companies/components/vat-lookup";
import {
  companyFormSchema,
  type CompanyFormValues,
} from "@/features/companies/schemas";
import { CustomFieldsSection } from "@/features/custom-fields/components/custom-fields-section";
import { COUNTRIES } from "@/lib/countries";
import type { Company, CustomFieldDefinition } from "@/lib/db/schema";

const NO_COUNTRY = "__none__";

type Props = {
  mode: "create" | "edit";
  company?: Company;
  customFieldDefinitions?: CustomFieldDefinition[];
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const emptyDefaults: CompanyFormValues = {
  name: "",
  website: "",
  email: "",
  phone: "",
  industry: "",
  vatNumber: "",
  country: "",
  city: "",
  postalCode: "",
  addressLine1: "",
  addressLine2: "",
  notes: "",
  customFields: {},
};

function defaultsFromCompany(c: Company): CompanyFormValues {
  return {
    name: c.name,
    website: c.website ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    industry: c.industry ?? "",
    vatNumber: c.vatNumber ?? "",
    country: c.country ?? "",
    city: c.city ?? "",
    postalCode: c.postalCode ?? "",
    addressLine1: c.addressLine1 ?? "",
    addressLine2: c.addressLine2 ?? "",
    notes: c.notes ?? "",
    customFields: (c.customFields as CompanyFormValues["customFields"]) ?? {},
  };
}

export function CompanyFormDialog({
  mode,
  company,
  customFieldDefinitions = [],
  children,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const defaultValues =
    mode === "edit" && company ? defaultsFromCompany(company) : emptyDefaults;

  const form = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (open) form.reset(defaultValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, company?.id]);

  const create = useAction(createCompanyAction, {
    onSuccess() {
      toast.success("Company created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateCompanyAction, {
    onSuccess() {
      toast.success("Company updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && company) {
      update.execute({ ...values, id: company.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const country = form.watch("country");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger render={children as React.ReactElement} />}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New company" : "Edit company"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Create a new company record."
              : "Update this company's details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldSet>
            <FieldLegend variant="label">Basics</FieldLegend>
            <FieldGroup>
              <Field data-invalid={!!errors.name}>
                <FieldLabel htmlFor="name">Name *</FieldLabel>
                <Input id="name" autoFocus {...form.register("name")} />
                <FieldError>{errors.name?.message}</FieldError>
              </Field>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="industry">Industry</FieldLabel>
                  <Input id="industry" {...form.register("industry")} />
                </Field>
                <Field>
                  <FieldLabel htmlFor="website">Website</FieldLabel>
                  <Input
                    id="website"
                    type="url"
                    placeholder="https://"
                    {...form.register("website")}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field data-invalid={!!errors.email}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    placeholder="info@example.com"
                    {...form.register("email")}
                  />
                  <FieldError>{errors.email?.message}</FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="phone">Phone</FieldLabel>
                  <Input id="phone" type="tel" {...form.register("phone")} />
                </Field>
              </div>
              <Field>
                <FieldLabel htmlFor="vatNumber">VAT number</FieldLabel>
                <Input
                  id="vatNumber"
                  placeholder="BE0123.456.789"
                  {...form.register("vatNumber")}
                />
                <FieldDescription>
                  Used for invoicing and Peppol compliance. Verify with the EU
                  VIES registry below.
                </FieldDescription>
                <VatLookup
                  vat={form.watch("vatNumber") ?? ""}
                  onApplyName={(name) =>
                    form.setValue("name", name, {
                      shouldDirty: true,
                      shouldValidate: true,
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

          <FieldSet className="mt-6">
            <FieldLegend variant="label">Notes</FieldLegend>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="notes" className="sr-only">
                  Notes
                </FieldLabel>
                <Textarea
                  id="notes"
                  rows={4}
                  placeholder="Internal notes about this company"
                  {...form.register("notes")}
                />
              </Field>
            </FieldGroup>
          </FieldSet>

          {customFieldDefinitions.length > 0 && (
            <FieldSet className="mt-6">
              <FieldLegend variant="label">Custom fields</FieldLegend>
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
                  ? "Create company"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
