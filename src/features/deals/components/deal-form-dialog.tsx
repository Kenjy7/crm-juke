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
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/app/date-picker";
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { MemberCombobox } from "@/features/members/components/member-combobox";
import type { MemberSelectOption } from "@/features/members/queries";
import { createDealAction, updateDealAction } from "@/features/deals/actions";
import { STAGE_LABELS } from "@/features/deals/components/stage-badge";
import {
  DEAL_CURRENCIES,
  DEAL_STAGES,
  type DealCurrency,
  dealFormSchema,
  type DealFormValues,
} from "@/features/deals/schemas";
import { CustomFieldsSection } from "@/features/custom-fields/components/custom-fields-section";
import type { CustomFieldDefinition, Deal } from "@/lib/db/schema";
import { centsToInput } from "@/lib/format";

type Props = {
  mode: "create" | "edit";
  deal?: Deal;
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  members?: MemberSelectOption[];
  customFieldDefinitions?: CustomFieldDefinition[];
  defaultCompanyId?: string | null;
  defaultContactId?: string | null;
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

const empty: DealFormValues = {
  title: "",
  value: "0",
  currency: "EUR",
  stage: "new",
  contactId: "",
  companyId: "",
  ownerId: "",
  expectedCloseDate: "",
  customFields: {},
};

function defaultsFromDeal(d: Deal): DealFormValues {
  const currency = (DEAL_CURRENCIES as readonly string[]).includes(d.currency)
    ? (d.currency as DealCurrency)
    : "EUR";
  return {
    title: d.title,
    value: centsToInput(d.valueCents),
    currency,
    stage: d.stage,
    contactId: d.contactId ?? "",
    companyId: d.companyId ?? "",
    ownerId: d.ownerId ?? "",
    expectedCloseDate: d.expectedCloseDate ?? "",
    customFields: (d.customFields as DealFormValues["customFields"]) ?? {},
  };
}

export function DealFormDialog({
  mode,
  deal,
  companies,
  contacts,
  members = [],
  customFieldDefinitions = [],
  defaultCompanyId,
  defaultContactId,
  children,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
}: Props) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = controlledOnOpenChange ?? setInternalOpen;

  const defaultValues =
    mode === "edit" && deal
      ? defaultsFromDeal(deal)
      : {
          ...empty,
          companyId: defaultCompanyId ?? "",
          contactId: defaultContactId ?? "",
        };

  const form = useForm<DealFormValues>({
    resolver: zodResolver(dealFormSchema),
    defaultValues,
  });

  useEffect(() => {
    if (open) form.reset(defaultValues);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, deal?.id, defaultCompanyId, defaultContactId]);

  const create = useAction(createDealAction, {
    onSuccess() {
      toast.success("Deal created");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateDealAction, {
    onSuccess() {
      toast.success("Deal updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && deal) {
      update.execute({ ...values, id: deal.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const stage = form.watch("stage");
  const currency = form.watch("currency");
  const companyId = form.watch("companyId");
  const contactId = form.watch("contactId");
  const ownerId = form.watch("ownerId");
  const closeDate = form.watch("expectedCloseDate");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger render={children as React.ReactElement} />}
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "New deal" : "Edit deal"}
          </DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Create a new deal record."
              : "Update this deal's details."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">Title *</FieldLabel>
              <Input id="title" autoFocus {...form.register("title")} />
              <FieldError>{errors.title?.message}</FieldError>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_8rem]">
              <Field data-invalid={!!errors.value}>
                <FieldLabel htmlFor="value">Value</FieldLabel>
                <Input
                  id="value"
                  inputMode="decimal"
                  placeholder="0.00"
                  {...form.register("value")}
                />
                <FieldDescription>Format: 1234 or 1234.56</FieldDescription>
                <FieldError>{errors.value?.message}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="currency">Currency</FieldLabel>
                <Select
                  value={currency}
                  onValueChange={(v) =>
                    form.setValue("currency", v as DealCurrency)
                  }
                >
                  <SelectTrigger id="currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEAL_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="stage">Stage</FieldLabel>
              <Select
                value={stage}
                onValueChange={(v) =>
                  form.setValue("stage", v as DealFormValues["stage"])
                }
              >
                <SelectTrigger id="stage">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DEAL_STAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {STAGE_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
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
              <Field>
                <FieldLabel htmlFor="contactId">Contact</FieldLabel>
                <ContactCombobox
                  id="contactId"
                  contacts={contacts}
                  value={contactId || null}
                  onChange={(v) =>
                    form.setValue("contactId", v ?? "", {
                      shouldDirty: true,
                    })
                  }
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="expectedCloseDate">
                  Expected close date
                </FieldLabel>
                <DatePicker
                  id="expectedCloseDate"
                  value={closeDate}
                  onChange={(v) =>
                    form.setValue("expectedCloseDate", v, {
                      shouldDirty: true,
                    })
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="ownerId">Owner</FieldLabel>
                <MemberCombobox
                  id="ownerId"
                  members={members}
                  value={ownerId || null}
                  onChange={(v) =>
                    form.setValue("ownerId", v ?? "", { shouldDirty: true })
                  }
                  placeholder="Unassigned"
                />
                <FieldDescription>
                  Drives the sales team report.
                </FieldDescription>
              </Field>
            </div>
          </FieldGroup>

          {customFieldDefinitions.length > 0 && (
            <div className="mt-6 border-t pt-4">
              <h3 className="text-sm font-medium mb-3">Custom fields</h3>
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
            </div>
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
                  ? "Create deal"
                  : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
