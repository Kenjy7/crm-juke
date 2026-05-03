// BTW (VAT) logic — geared toward a Belgian-issuing freelancer/agency.
// All rates are returned as decimal percentages (e.g. 21 means 21%).

import type { Company, Workspace } from "@/lib/db/schema";

// Belgian standard VAT rates per category — surfaced in the per-line picker
// on quotes/invoices so a freelancer can switch between standard, reduced,
// reverse charge, and export rates with one click.
//
// BE 0% = export or reverse charge; 6% covers food, books, water, some
// renovations; 12% covers a small set (restaurants on alcohol-free meals,
// social housing); 21% is the default rate for B2B services.
export const BE_VAT_PRESETS: { value: number; label: string; hint: string }[] = [
  { value: 21, label: "21%", hint: "Standard rate (default for B2B services)" },
  { value: 12, label: "12%", hint: "Reduced — restaurants, social housing" },
  { value: 6, label: "6%", hint: "Reduced — food, books, renovations" },
  { value: 0, label: "0%", hint: "Reverse charge or export" },
];

const EU_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR",
  "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL",
  "PL", "PT", "RO", "SK", "SI", "ES", "SE",
]);

const NORTHERN_IRELAND_PREFIX = "XI"; // EU VAT for goods only — treat as EU.

export type VatScenario =
  | "domestic"
  | "intra_eu_b2b_reverse_charge"
  | "intra_eu_b2c"
  | "export_outside_eu"
  | "issuer_unknown";

export type VatSuggestion = {
  rate: number;
  scenario: VatScenario;
  note: string;
};

function normalizeVat(vat: string | null | undefined): string {
  if (!vat) return "";
  return vat.replace(/[\s.\-_]/g, "").toUpperCase();
}

function vatCountry(vat: string): string {
  return vat.slice(0, 2);
}

function isEuCountry(code: string | null | undefined): boolean {
  if (!code) return false;
  const c = code.toUpperCase();
  return EU_COUNTRIES.has(c) || c === NORTHERN_IRELAND_PREFIX;
}

/**
 * Suggests a default VAT rate for a quote based on issuer + customer.
 *
 * Belgian rules (simplified):
 *   - Issuer BE → customer BE (any):           21% (default standard rate)
 *   - Issuer BE → customer EU + valid VAT:     0% (BTW verlegd / reverse charge)
 *   - Issuer BE → customer EU, no VAT (B2C):   21% (BE rate, OSS not modeled)
 *   - Issuer BE → customer non-EU:             0% (export)
 *
 * The user can always override per line; this only sets a sensible default.
 */
export function suggestVatRate(
  workspace: Pick<Workspace, "issuerCountry" | "defaultVatRate">,
  company: Pick<Company, "country" | "vatNumber"> | null,
): VatSuggestion {
  const issuer = workspace.issuerCountry?.toUpperCase() ?? null;
  const standardRate = Number(workspace.defaultVatRate ?? "21");

  if (!issuer) {
    return {
      rate: standardRate,
      scenario: "issuer_unknown",
      note: "Set your country in Settings → Workspace to apply BTW rules automatically.",
    };
  }

  if (!company) {
    return {
      rate: standardRate,
      scenario: "domestic",
      note: `Default ${standardRate}% (${issuer} domestic rate).`,
    };
  }

  const customerCountry = (company.country ?? "").toUpperCase();
  const customerVat = normalizeVat(company.vatNumber);

  if (customerCountry && customerCountry === issuer) {
    return {
      rate: standardRate,
      scenario: "domestic",
      note: `${issuer} → ${issuer}: standard rate ${standardRate}%.`,
    };
  }

  const customerInEu =
    isEuCountry(customerCountry) ||
    (customerVat && isEuCountry(vatCountry(customerVat)));

  if (customerInEu) {
    if (customerVat && vatCountry(customerVat) !== issuer) {
      return {
        rate: 0,
        scenario: "intra_eu_b2b_reverse_charge",
        note: "Intra-EU B2B with valid VAT number — reverse charge (BTW verlegd, 0%).",
      };
    }
    return {
      rate: standardRate,
      scenario: "intra_eu_b2c",
      note: `Intra-EU customer without VAT number — applying ${issuer} rate ${standardRate}%.`,
    };
  }

  return {
    rate: 0,
    scenario: "export_outside_eu",
    note: "Customer outside the EU — export (0%).",
  };
}

export const SCENARIO_LABEL: Record<VatScenario, string> = {
  domestic: "Domestic",
  intra_eu_b2b_reverse_charge: "Intra-EU reverse charge",
  intra_eu_b2c: "Intra-EU B2C",
  export_outside_eu: "Export (non-EU)",
  issuer_unknown: "Issuer country missing",
};
