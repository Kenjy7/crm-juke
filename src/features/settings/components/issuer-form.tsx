"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { updateIssuerAction } from "@/features/settings/actions";
import {
  issuerSettingsSchema,
  type IssuerSettingsValues,
} from "@/features/settings/schemas";
import { COUNTRIES } from "@/lib/countries";
import type { Workspace } from "@/lib/db/schema";

const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "DKK", "SEK", "NOK"] as const;

function defaultsFromWorkspace(w: Workspace): IssuerSettingsValues {
  return {
    issuerLegalName: w.issuerLegalName ?? "",
    issuerVatNumber: w.issuerVatNumber ?? "",
    issuerEmail: w.issuerEmail ?? "",
    issuerPhone: w.issuerPhone ?? "",
    issuerWebsite: w.issuerWebsite ?? "",
    issuerAddressLine1: w.issuerAddressLine1 ?? "",
    issuerAddressLine2: w.issuerAddressLine2 ?? "",
    issuerPostalCode: w.issuerPostalCode ?? "",
    issuerCity: w.issuerCity ?? "",
    issuerCountry: w.issuerCountry ?? "",
    issuerIban: w.issuerIban ?? "",
    issuerBic: w.issuerBic ?? "",
    defaultCurrency:
      (CURRENCIES as readonly string[]).includes(w.defaultCurrency)
        ? (w.defaultCurrency as (typeof CURRENCIES)[number])
        : "EUR",
    defaultVatRate: w.defaultVatRate ?? "21.00",
    quoteFooterNote: w.quoteFooterNote ?? "",
    peppolEnabled: w.peppolEnabled ?? false,
    peppolEndpointId: w.peppolEndpointId ?? "",
    peppolEndpointScheme: w.peppolEndpointScheme ?? "",
  };
}

export function IssuerForm({ workspace }: { workspace: Workspace }) {
  const form = useForm<IssuerSettingsValues>({
    resolver: zodResolver(issuerSettingsSchema),
    defaultValues: defaultsFromWorkspace(workspace),
  });

  const { execute, isExecuting } = useAction(updateIssuerAction, {
    onSuccess() {
      toast.success("Issuer settings saved");
      form.reset(form.getValues());
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const onSubmit = form.handleSubmit((values) => execute(values));
  const { errors, isDirty } = form.formState;
  const country = form.watch("issuerCountry");
  const currency = form.watch("defaultCurrency");
  const peppolEnabled = form.watch("peppolEnabled");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Issuer details</CardTitle>
        <CardDescription>
          Used as the &quot;from&quot; party on quotes and invoices.
          Belgian BTW rules are applied automatically when your country is set.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field data-invalid={!!errors.issuerLegalName}>
                <FieldLabel htmlFor="issuerLegalName">Legal name</FieldLabel>
                <Input
                  id="issuerLegalName"
                  {...form.register("issuerLegalName")}
                />
                <FieldError>{errors.issuerLegalName?.message}</FieldError>
              </Field>
              <Field data-invalid={!!errors.issuerVatNumber}>
                <FieldLabel htmlFor="issuerVatNumber">VAT number</FieldLabel>
                <Input
                  id="issuerVatNumber"
                  placeholder="BE0123456789"
                  {...form.register("issuerVatNumber")}
                />
                <FieldError>{errors.issuerVatNumber?.message}</FieldError>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="issuerEmail">Email</FieldLabel>
                <Input id="issuerEmail" {...form.register("issuerEmail")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="issuerPhone">Phone</FieldLabel>
                <Input id="issuerPhone" {...form.register("issuerPhone")} />
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="issuerWebsite">Website</FieldLabel>
              <Input id="issuerWebsite" {...form.register("issuerWebsite")} />
            </Field>

            <Field>
              <FieldLabel htmlFor="issuerAddressLine1">Street</FieldLabel>
              <Input
                id="issuerAddressLine1"
                {...form.register("issuerAddressLine1")}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="issuerAddressLine2">
                Address line 2
              </FieldLabel>
              <Input
                id="issuerAddressLine2"
                {...form.register("issuerAddressLine2")}
              />
            </Field>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[8rem_1fr_10rem]">
              <Field>
                <FieldLabel htmlFor="issuerPostalCode">Postal code</FieldLabel>
                <Input
                  id="issuerPostalCode"
                  {...form.register("issuerPostalCode")}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="issuerCity">City</FieldLabel>
                <Input id="issuerCity" {...form.register("issuerCity")} />
              </Field>
              <Field data-invalid={!!errors.issuerCountry}>
                <FieldLabel htmlFor="issuerCountry">Country</FieldLabel>
                <Select
                  value={country}
                  onValueChange={(v) =>
                    form.setValue("issuerCountry", v ?? "", {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="issuerCountry">
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTRIES.map((c) => (
                      <SelectItem key={c.code} value={c.code}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError>{errors.issuerCountry?.message}</FieldError>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="issuerIban">IBAN</FieldLabel>
                <Input
                  id="issuerIban"
                  placeholder="BE68 5390 0754 7034"
                  {...form.register("issuerIban")}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="issuerBic">BIC</FieldLabel>
                <Input id="issuerBic" {...form.register("issuerBic")} />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-[1fr_8rem]">
              <Field>
                <FieldLabel htmlFor="defaultCurrency">
                  Default currency
                </FieldLabel>
                <Select
                  value={currency}
                  onValueChange={(v) =>
                    form.setValue(
                      "defaultCurrency",
                      v as IssuerSettingsValues["defaultCurrency"],
                      { shouldDirty: true },
                    )
                  }
                >
                  <SelectTrigger id="defaultCurrency">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field data-invalid={!!errors.defaultVatRate}>
                <FieldLabel htmlFor="defaultVatRate">VAT %</FieldLabel>
                <Input
                  id="defaultVatRate"
                  inputMode="decimal"
                  {...form.register("defaultVatRate")}
                />
                <FieldError>{errors.defaultVatRate?.message}</FieldError>
              </Field>
            </div>

            <Field>
              <FieldLabel htmlFor="quoteFooterNote">
                Quote footer note
              </FieldLabel>
              <Textarea
                id="quoteFooterNote"
                rows={3}
                placeholder="Payment terms, legal mentions, …"
                {...form.register("quoteFooterNote")}
              />
              <FieldDescription>
                Shown at the bottom of every quote PDF.
              </FieldDescription>
            </Field>

            <div className="border-t pt-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold">Peppol e-invoicing</h3>
                <p className="text-muted-foreground text-xs">
                  Required for Belgian B2B invoicing from 2026 onwards.
                </p>
              </div>

              <Field>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={peppolEnabled}
                    onCheckedChange={(v) =>
                      form.setValue("peppolEnabled", v === true, {
                        shouldDirty: true,
                      })
                    }
                  />
                  Enable Peppol dispatch from this workspace
                </label>
              </Field>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="peppolEndpointId">
                    Legal entity / endpoint ID
                  </FieldLabel>
                  <Input
                    id="peppolEndpointId"
                    placeholder="Storecove legal_entity_id"
                    {...form.register("peppolEndpointId")}
                  />
                  <FieldDescription>
                    For Storecove this is the numeric legal_entity_id from your
                    account.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="peppolEndpointScheme">
                    Endpoint scheme
                  </FieldLabel>
                  <Input
                    id="peppolEndpointScheme"
                    placeholder="9925 (BE-VAT)"
                    {...form.register("peppolEndpointScheme")}
                  />
                  <FieldDescription>
                    Defaults to 9925 for Belgium when blank.
                  </FieldDescription>
                </Field>
              </div>
            </div>
          </FieldGroup>
        </CardContent>
        <CardFooter className="border-t bg-muted/30 mt-6 flex justify-end">
          <Button type="submit" disabled={!isDirty || isExecuting}>
            {isExecuting ? "Saving…" : "Save changes"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
