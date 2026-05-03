"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { GripVertical, Plus, Trash2 } from "lucide-react";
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
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { DealCombobox } from "@/features/deals/components/deal-combobox";
import type { DealSelectOption } from "@/features/deals/queries";
import {
  createInvoiceAction,
  updateInvoiceAction,
} from "@/features/invoices/actions";
import {
  INVOICE_CURRENCIES,
  INVOICE_STATUSES,
  type InvoiceCurrency,
  type InvoiceFormValues,
  invoiceFormSchema,
  type InvoiceStatus,
} from "@/features/invoices/schemas";
import { computeInvoice } from "@/features/invoices/totals";
import { InsertTemplateButton } from "@/features/line-item-templates/components/insert-template-button";
import type { LineItemTemplateRow } from "@/features/line-item-templates/queries";
import { VatRatePicker } from "@/features/quotes/components/vat-rate-picker";
import type { Invoice, Workspace } from "@/lib/db/schema";
import { centsToInput, formatCents } from "@/lib/format";
import { INVOICE_STATUS_LABELS } from "./status-badge";

type Props =
  | {
      mode: "create";
      workspace: Workspace;
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      templates?: LineItemTemplateRow[];
      defaultNumber: string;
      defaultCompanyId?: string | null;
      defaultDealId?: string | null;
      defaultQuoteId?: string | null;
    }
  | {
      mode: "edit";
      workspace: Workspace;
      companies: CompanyOption[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      templates?: LineItemTemplateRow[];
      invoice: Invoice & {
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

function addDaysIso(base: string, days: number): string {
  const d = new Date(base + "T00:00:00");
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildEditDefaults(
  invoice: Extract<Props, { mode: "edit" }>["invoice"],
): InvoiceFormValues {
  return {
    title: invoice.title ?? "",
    status: invoice.status,
    currency: ((INVOICE_CURRENCIES as readonly string[]).includes(
      invoice.currency,
    )
      ? invoice.currency
      : "EUR") as InvoiceCurrency,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paymentTerms: invoice.paymentTerms ?? "",
    companyId: invoice.companyId ?? "",
    contactId: invoice.contactId ?? "",
    dealId: invoice.dealId ?? "",
    quoteId: invoice.quoteId ?? "",
    notes: invoice.notes ?? "",
    lines: invoice.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: centsToInput(l.unitPriceCents),
      vatRate: String(l.vatRate),
    })),
  };
}

export function InvoiceForm(props: Props) {
  const router = useRouter();

  const today = todayIso();
  const defaultValues: InvoiceFormValues =
    props.mode === "edit"
      ? buildEditDefaults(props.invoice)
      : {
          title: "",
          status: "draft",
          currency: ((INVOICE_CURRENCIES as readonly string[]).includes(
            props.workspace.defaultCurrency,
          )
            ? props.workspace.defaultCurrency
            : "EUR") as InvoiceCurrency,
          issueDate: today,
          dueDate: addDaysIso(today, 30),
          paymentTerms: "Net 30",
          companyId: props.defaultCompanyId ?? "",
          contactId: "",
          dealId: props.defaultDealId ?? "",
          quoteId: props.defaultQuoteId ?? "",
          notes: "",
          lines: [
            {
              description: "",
              quantity: "1",
              unitPrice: "0.00",
              vatRate: props.workspace.defaultVatRate ?? "21",
            },
          ],
        };

  const form = useForm<InvoiceFormValues>({
    resolver: zodResolver(invoiceFormSchema),
    defaultValues,
  });

  const fields = useFieldArray({ control: form.control, name: "lines" });
  const { errors } = form.formState;

  const watchedLines = form.watch("lines");
  const currency = form.watch("currency");
  const status = form.watch("status");
  const companyId = form.watch("companyId");
  const contactId = form.watch("contactId");
  const dealId = form.watch("dealId");
  const issueDate = form.watch("issueDate");
  const dueDate = form.watch("dueDate");

  const totals = useMemo(() => computeInvoice(watchedLines), [watchedLines]);

  const create = useAction(createInvoiceAction, {
    onSuccess({ data }) {
      toast.success(`Invoice ${data?.number ?? ""} created`);
      if (data?.id) router.push(`/invoices/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateInvoiceAction, {
    onSuccess() {
      toast.success("Invoice updated");
      if (props.mode === "edit") router.push(`/invoices/${props.invoice.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.invoice.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Header</CardTitle>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.title}>
              <FieldLabel htmlFor="title">Title</FieldLabel>
              <Input
                id="title"
                placeholder="Optional — shown on the PDF subject line"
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
                    form.setValue("status", v as InvoiceStatus, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVOICE_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {INVOICE_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="currency">Currency</FieldLabel>
                <Select
                  value={currency}
                  onValueChange={(v) =>
                    form.setValue("currency", v as InvoiceCurrency, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INVOICE_CURRENCIES.map((c) => (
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
              <Field data-invalid={!!errors.issueDate}>
                <FieldLabel htmlFor="issueDate">Issue date *</FieldLabel>
                <DatePicker
                  id="issueDate"
                  value={issueDate}
                  onChange={(v) =>
                    form.setValue("issueDate", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.issueDate?.message}</FieldError>
              </Field>
              <Field data-invalid={!!errors.dueDate}>
                <FieldLabel htmlFor="dueDate">Due date *</FieldLabel>
                <DatePicker
                  id="dueDate"
                  value={dueDate}
                  onChange={(v) =>
                    form.setValue("dueDate", v, { shouldDirty: true })
                  }
                />
                <FieldError>{errors.dueDate?.message}</FieldError>
              </Field>
              <div />
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="companyId">Customer (company)</FieldLabel>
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
          <div className="flex items-center gap-2">
            {props.templates && props.templates.length > 0 && (
              <InsertTemplateButton
                templates={props.templates}
                onInsert={(line) => fields.append(line)}
              />
            )}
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
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="w-8" aria-hidden />
                <th className="py-2 pr-3 font-medium">Description</th>
                <th className="py-2 pr-3 font-medium w-20 text-right">Qty</th>
                <th className="py-2 pr-3 font-medium w-32 text-right">
                  Unit price
                </th>
                <th className="py-2 pr-3 font-medium w-20 text-right">VAT %</th>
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
                    <td className="text-muted-foreground py-2 pr-1">
                      <GripVertical className="size-4 opacity-50" />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        aria-invalid={!!lineErrors?.description}
                        placeholder="What are you billing?"
                        {...form.register(`lines.${index}.description`)}
                      />
                      {lineErrors?.description?.message && (
                        <p className="text-destructive mt-1 text-xs">
                          {lineErrors.description.message}
                        </p>
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        aria-invalid={!!lineErrors?.quantity}
                        {...form.register(`lines.${index}.quantity`)}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <Input
                        inputMode="decimal"
                        className="text-right tabular-nums"
                        aria-invalid={!!lineErrors?.unitPrice}
                        {...form.register(`lines.${index}.unitPrice`)}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <VatRatePicker
                        aria-invalid={!!lineErrors?.vatRate}
                        {...form.register(`lines.${index}.vatRate`)}
                        onPresetSelect={(rate) =>
                          form.setValue(
                            `lines.${index}.vatRate`,
                            String(rate),
                            { shouldDirty: true },
                          )
                        }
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
              <tr className="border-border/60 border-t">
                <td colSpan={5} className="py-2 pr-3 text-right font-medium">
                  Subtotal
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatCents(totals.subtotalCents, currency)}
                </td>
                <td />
              </tr>
              {totals.vatByRate.map((b) => (
                <tr key={b.rate}>
                  <td
                    colSpan={5}
                    className="py-1 pr-3 text-right text-xs text-muted-foreground"
                  >
                    VAT {b.rate}% on {formatCents(b.baseCents, currency)}
                  </td>
                  <td className="py-1 pr-3 text-right tabular-nums">
                    {formatCents(b.vatCents, currency)}
                  </td>
                  <td />
                </tr>
              ))}
              <tr className="border-border/60 border-t font-semibold">
                <td colSpan={5} className="py-2 pr-3 text-right">
                  Total
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatCents(totals.totalCents, currency)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
          {errors.lines?.message && (
            <p className="text-destructive mt-2 text-xs">
              {errors.lines.message}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notes</CardTitle>
        </CardHeader>
        <CardContent>
          <Field>
            <FieldLabel htmlFor="notes">Internal notes</FieldLabel>
            <Textarea
              id="notes"
              rows={4}
              placeholder="Optional — visible on the PDF if you want."
              {...form.register("notes")}
            />
            <FieldDescription>
              Shown above the footer on the PDF.
            </FieldDescription>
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
              ? "Create invoice"
              : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
