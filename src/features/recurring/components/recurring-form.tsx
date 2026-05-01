"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { toast } from "sonner";
import { DatePicker } from "@/components/app/date-picker";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  createRecurringAction,
  updateRecurringAction,
} from "@/features/recurring/actions";
import {
  RECURRING_CURRENCIES,
  type RecurringCurrency,
  type RecurringFormValues,
  recurringFormSchema,
  SUBSCRIPTION_INTERVALS,
  SUBSCRIPTION_STATUSES,
  type SubscriptionInterval,
  type SubscriptionStatus,
} from "@/features/recurring/schemas";
import { computeInvoice } from "@/features/invoices/totals";
import type { RecurringInvoice, Workspace } from "@/lib/db/schema";
import { centsToInput, formatCents } from "@/lib/format";

type Props =
  | {
      mode: "create";
      workspace: Workspace;
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      defaultCompanyId?: string | null;
      defaultDealId?: string | null;
    }
  | {
      mode: "edit";
      workspace: Workspace;
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      template: RecurringInvoice & {
        lines: {
          description: string;
          quantity: string;
          unitPriceCents: bigint;
          vatRate: string;
        }[];
      };
    };

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const INTERVAL_LABELS: Record<SubscriptionInterval, string> = {
  weekly: "Weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  yearly: "Yearly",
};

const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
};

function buildEditDefaults(
  template: Extract<Props, { mode: "edit" }>["template"],
): RecurringFormValues {
  return {
    title: template.title ?? "",
    status: template.status,
    interval: template.interval,
    intervalCount: template.intervalCount,
    currency: ((RECURRING_CURRENCIES as readonly string[]).includes(
      template.currency,
    )
      ? template.currency
      : "EUR") as RecurringCurrency,
    paymentTerms: template.paymentTerms ?? "",
    dueDays: template.dueDays,
    companyId: template.companyId ?? "",
    contactId: template.contactId ?? "",
    dealId: template.dealId ?? "",
    notes: template.notes ?? "",
    startDate: template.startDate,
    endDate: template.endDate ?? "",
    nextRunDate: template.nextRunDate,
    autoSend: template.autoSend,
    lines: template.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: centsToInput(l.unitPriceCents),
      vatRate: String(l.vatRate),
    })),
  };
}

export function RecurringForm(props: Props) {
  const router = useRouter();
  const today = todayIso();

  const defaultValues: RecurringFormValues =
    props.mode === "edit"
      ? buildEditDefaults(props.template)
      : {
          title: "",
          status: "active",
          interval: "monthly",
          intervalCount: 1,
          currency: ((RECURRING_CURRENCIES as readonly string[]).includes(
            props.workspace.defaultCurrency,
          )
            ? props.workspace.defaultCurrency
            : "EUR") as RecurringCurrency,
          paymentTerms: "Net 30",
          dueDays: 30,
          companyId: props.defaultCompanyId ?? "",
          contactId: "",
          dealId: props.defaultDealId ?? "",
          notes: "",
          startDate: today,
          endDate: "",
          nextRunDate: today,
          autoSend: false,
          lines: [
            {
              description: "",
              quantity: "1",
              unitPrice: "0.00",
              vatRate: props.workspace.defaultVatRate ?? "21",
            },
          ],
        };

  const form = useForm<RecurringFormValues>({
    resolver: zodResolver(recurringFormSchema),
    defaultValues,
  });

  const fields = useFieldArray({ control: form.control, name: "lines" });
  const { errors } = form.formState;
  const watchedLines = form.watch("lines");
  const currency = form.watch("currency");
  const status = form.watch("status");
  const interval = form.watch("interval");
  const startDate = form.watch("startDate");
  const endDate = form.watch("endDate");
  const nextRunDate = form.watch("nextRunDate");
  const companyId = form.watch("companyId");
  const contactId = form.watch("contactId");
  const dealId = form.watch("dealId");

  const totals = useMemo(() => computeInvoice(watchedLines), [watchedLines]);

  const create = useAction(createRecurringAction, {
    onSuccess({ data }) {
      toast.success("Recurring invoice created");
      if (data?.id) router.push(`/recurring/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateRecurringAction, {
    onSuccess() {
      toast.success("Recurring invoice updated");
      if (props.mode === "edit") router.push(`/recurring/${props.template.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.template.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">Title</FieldLabel>
              <Input
                id="title"
                placeholder="e.g. Monthly hosting"
                {...form.register("title")}
              />
              <FieldError>{errors.title?.message}</FieldError>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="status">Status</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(v) =>
                    form.setValue("status", v as SubscriptionStatus, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUBSCRIPTION_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="interval">Interval</FieldLabel>
                <Select
                  value={interval}
                  onValueChange={(v) =>
                    form.setValue("interval", v as SubscriptionInterval, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="interval">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SUBSCRIPTION_INTERVALS.map((s) => (
                      <SelectItem key={s} value={s}>
                        {INTERVAL_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="intervalCount">Every (count)</FieldLabel>
                <Input
                  id="intervalCount"
                  type="number"
                  min={1}
                  max={52}
                  {...form.register("intervalCount", { valueAsNumber: true })}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="currency">Currency</FieldLabel>
                <Select
                  value={currency}
                  onValueChange={(v) =>
                    form.setValue("currency", v as RecurringCurrency, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RECURRING_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="paymentTerms">Payment terms</FieldLabel>
                <Input
                  id="paymentTerms"
                  placeholder="Net 30"
                  {...form.register("paymentTerms")}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="dueDays">Due days</FieldLabel>
                <Input
                  id="dueDays"
                  type="number"
                  min={0}
                  max={365}
                  {...form.register("dueDays", { valueAsNumber: true })}
                />
              </Field>

              <Field data-invalid={!!errors.startDate}>
                <FieldLabel htmlFor="startDate">Start date *</FieldLabel>
                <DatePicker
                  id="startDate"
                  value={startDate}
                  onChange={(v) =>
                    form.setValue("startDate", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.startDate?.message}</FieldError>
              </Field>
              <Field data-invalid={!!errors.nextRunDate}>
                <FieldLabel htmlFor="nextRunDate">Next run *</FieldLabel>
                <DatePicker
                  id="nextRunDate"
                  value={nextRunDate}
                  onChange={(v) =>
                    form.setValue("nextRunDate", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.nextRunDate?.message}</FieldError>
              </Field>
              <Field>
                <FieldLabel htmlFor="endDate">End date (optional)</FieldLabel>
                <DatePicker
                  id="endDate"
                  value={endDate}
                  onChange={(v) =>
                    form.setValue("endDate", v, { shouldDirty: true })
                  }
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="companyId">Customer</FieldLabel>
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
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Lines</CardTitle>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              fields.append({
                description: "",
                quantity: "1",
                unitPrice: "0.00",
                vatRate: props.workspace.defaultVatRate ?? "21",
              })
            }
          >
            <Plus className="size-4" />
            Add line
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="py-2 pr-3 font-medium">Description</th>
                <th className="py-2 pr-3 font-medium w-20 text-right">Qty</th>
                <th className="py-2 pr-3 font-medium w-32 text-right">
                  Unit price
                </th>
                <th className="py-2 pr-3 font-medium w-20 text-right">
                  VAT %
                </th>
                <th className="py-2 pr-3 font-medium w-32 text-right">Total</th>
                <th className="w-8" aria-hidden />
              </tr>
            </thead>
            <tbody>
              {fields.fields.map((field, index) => {
                const lineTotals = totals.lines[index];
                const lineErrors = errors.lines?.[index];
                return (
                  <tr
                    key={field.id}
                    className="border-border/60 border-t align-top"
                  >
                    <td className="py-2 pr-3">
                      <Input
                        aria-invalid={!!lineErrors?.description}
                        placeholder="What are you billing?"
                        {...form.register(`lines.${index}.description`)}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        {...form.register(`lines.${index}.quantity`)}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        {...form.register(`lines.${index}.unitPrice`)}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        {...form.register(`lines.${index}.vatRate`)}
                      />
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {lineTotals
                        ? formatCents(lineTotals.totalCents, currency)
                        : "—"}
                    </td>
                    <td className="py-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => fields.remove(index)}
                        disabled={fields.fields.length === 1}
                        aria-label="Remove line"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-border/60 border-t font-semibold">
                <td colSpan={4} className="py-2 pr-3 text-right">
                  Total per run
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatCents(totals.totalCents, currency)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <Field>
            <FieldLabel htmlFor="notes">Notes</FieldLabel>
            <Textarea id="notes" rows={4} {...form.register("notes")} />
          </Field>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          onClick={() => router.back()}
          disabled={isPending}
        >
          Cancel
        </Button>
        <Button type="submit" disabled={isPending}>
          {isPending
            ? "Saving…"
            : props.mode === "create"
              ? "Create recurring invoice"
              : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
