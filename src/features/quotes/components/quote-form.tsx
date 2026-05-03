"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { GripVertical, Plus, Sparkles, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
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
import { suggestQuoteSubjectAction } from "@/features/ai/actions";
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { DealCombobox } from "@/features/deals/components/deal-combobox";
import type { DealSelectOption } from "@/features/deals/queries";
import {
  createQuoteAction,
  updateQuoteAction,
} from "@/features/quotes/actions";
import {
  QUOTE_CURRENCIES,
  QUOTE_STATUSES,
  type QuoteCurrency,
  type QuoteFormValues,
  quoteFormSchema,
  type QuoteStatus,
} from "@/features/quotes/schemas";
import { computeQuote } from "@/features/quotes/totals";
import { suggestVatRate } from "@/features/quotes/vat";
import { VatRatePicker } from "@/features/quotes/components/vat-rate-picker";
import { InsertTemplateButton } from "@/features/line-item-templates/components/insert-template-button";
import type { LineItemTemplateRow } from "@/features/line-item-templates/queries";
import type { Company, Quote, Workspace } from "@/lib/db/schema";
import { centsToInput, formatCents } from "@/lib/format";
import { QUOTE_STATUS_LABELS } from "./status-badge";

type Props =
  | {
      mode: "create";
      workspace: Workspace;
      companies: CompanyOption[];
      companiesFull: Pick<Company, "id" | "country" | "vatNumber">[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      templates?: LineItemTemplateRow[];
      defaultNumber: string;
      defaultCompanyId?: string | null;
      defaultDealId?: string | null;
      aiConfigured?: boolean;
    }
  | {
      mode: "edit";
      workspace: Workspace;
      companies: CompanyOption[];
      companiesFull: Pick<Company, "id" | "country" | "vatNumber">[];
      contacts: ContactSelectOption[];
      deals: DealSelectOption[];
      templates?: LineItemTemplateRow[];
      quote: Quote & {
        lines: {
          description: string;
          quantity: string;
          unitPriceCents: bigint;
          vatRate: string;
        }[];
      };
      aiConfigured?: boolean;
    };

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildEditDefaults(
  quote: Extract<Props, { mode: "edit" }>["quote"],
): QuoteFormValues {
  return {
    title: quote.title ?? "",
    status: quote.status,
    currency: ((QUOTE_CURRENCIES as readonly string[]).includes(quote.currency)
      ? quote.currency
      : "EUR") as QuoteCurrency,
    issueDate: quote.issueDate,
    validUntil: quote.validUntil ?? "",
    companyId: quote.companyId ?? "",
    contactId: quote.contactId ?? "",
    dealId: quote.dealId ?? "",
    notes: quote.notes ?? "",
    lines: quote.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: centsToInput(l.unitPriceCents),
      vatRate: String(l.vatRate),
    })),
  };
}

export function QuoteForm(props: Props) {
  const router = useRouter();

  const defaultValues: QuoteFormValues =
    props.mode === "edit"
      ? buildEditDefaults(props.quote)
      : {
          title: "",
          status: "draft",
          currency: ((QUOTE_CURRENCIES as readonly string[]).includes(
            props.workspace.defaultCurrency,
          )
            ? props.workspace.defaultCurrency
            : "EUR") as QuoteCurrency,
          issueDate: todayIso(),
          validUntil: "",
          companyId: props.defaultCompanyId ?? "",
          contactId: "",
          dealId: props.defaultDealId ?? "",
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

  const form = useForm<QuoteFormValues>({
    resolver: zodResolver(quoteFormSchema),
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
  const validUntil = form.watch("validUntil");

  const totals = useMemo(() => computeQuote(watchedLines), [watchedLines]);

  const selectedCompany = useMemo(
    () => props.companiesFull.find((c) => c.id === companyId) ?? null,
    [companyId, props.companiesFull],
  );

  const suggestion = useMemo(
    () => suggestVatRate(props.workspace, selectedCompany),
    [props.workspace, selectedCompany],
  );

  // When the customer changes, refresh the suggested rate on lines that
  // still hold the workspace default (so user-edited rates aren't clobbered).
  const baseRate = props.workspace.defaultVatRate ?? "21";
  useEffect(() => {
    const lines = form.getValues("lines");
    const next = lines.map((l) => {
      const looksDefault =
        l.vatRate === baseRate || l.vatRate === `${Number(baseRate)}`;
      return looksDefault
        ? { ...l, vatRate: String(suggestion.rate) }
        : l;
    });
    form.setValue("lines", next, { shouldDirty: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId]);

  const customerName =
    props.companies.find((c) => c.id === companyId)?.name ?? null;

  const subjectSuggest = useAction(suggestQuoteSubjectAction, {
    onSuccess({ data }) {
      if (data?.subject) {
        form.setValue("title", data.subject, { shouldDirty: true });
        toast.success("Subject suggested");
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const create = useAction(createQuoteAction, {
    onSuccess({ data }) {
      toast.success(`Quote ${data?.number ?? ""} created`);
      if (data?.id) router.push(`/quotes/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateQuoteAction, {
    onSuccess() {
      toast.success("Quote updated");
      if (props.mode === "edit") router.push(`/quotes/${props.quote.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.quote.id });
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
              <div className="flex gap-2">
                <Input
                  id="title"
                  placeholder="Optional — shown on the PDF subject line"
                  {...form.register("title")}
                />
                {props.aiConfigured && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={
                      subjectSuggest.isExecuting ||
                      watchedLines.every((l) => !l.description.trim())
                    }
                    onClick={() =>
                      subjectSuggest.execute({
                        lines: watchedLines
                          .filter((l) => l.description.trim() !== "")
                          .map((l) => ({ description: l.description })),
                        customerName: customerName ?? undefined,
                      })
                    }
                  >
                    <Sparkles className="size-4" />
                    {subjectSuggest.isExecuting ? "…" : "Suggest"}
                  </Button>
                )}
              </div>
              <FieldError>{errors.title?.message}</FieldError>
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="status">Status</FieldLabel>
                <Select
                  value={status}
                  onValueChange={(v) =>
                    form.setValue("status", v as QuoteStatus, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUOTE_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {QUOTE_STATUS_LABELS[s]}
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
                    form.setValue("currency", v as QuoteCurrency, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="currency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {QUOTE_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <div />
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
              <Field>
                <FieldLabel htmlFor="validUntil">Valid until</FieldLabel>
                <DatePicker
                  id="validUntil"
                  value={validUntil}
                  onChange={(v) =>
                    form.setValue("validUntil", v, { shouldDirty: true })
                  }
                />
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

            <div className="bg-muted/50 text-muted-foreground rounded-md border p-3 text-xs">
              <span className="text-foreground font-medium">BTW logic: </span>
              {suggestion.note}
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
                  vatRate: String(suggestion.rate),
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
                  <td colSpan={5} className="py-1 pr-3 text-right text-xs text-muted-foreground">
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
              ? "Create quote"
              : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
