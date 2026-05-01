import "server-only";
import type { InvoiceWithRelations } from "@/features/invoices/queries";
import { computeInvoice } from "@/features/invoices/totals";

// Peppol BIS Billing 3.0 — generates a UBL 2.1 Invoice document for the
// given record. Reference: https://docs.peppol.eu/poacc/billing/3.0/
//
// We support the BE B2B happy path: VAT-registered supplier and customer,
// mixed VAT rates per line, EUR. Other currencies and reverse-charge
// scenarios will validate but may need profile tweaks.

const ESC_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

function esc(value: string | null | undefined): string {
  if (value == null) return "";
  return value.replace(/[&<>"']/g, (c) => ESC_MAP[c] ?? c);
}

function fmtCents(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = abs % 100n;
  return `${sign}${whole.toString()}.${frac.toString().padStart(2, "0")}`;
}

// Determines the Peppol electronic-address scheme for a given country.
// 9925 (BE-VAT) is the dominant scheme for Belgian B2B invoices; for
// other EU countries we fall back to the country's VAT-number scheme.
const VAT_SCHEME_BY_COUNTRY: Record<string, string> = {
  BE: "9925",
  NL: "9944",
  DE: "9930",
  FR: "9957",
  ES: "9920",
  IT: "9906",
  AT: "9915",
  LU: "9938",
  IE: "9935",
  PT: "9946",
  PL: "9945",
  DK: "9923",
  SE: "9955",
  FI: "9925", // fallback — FI uses 0037 (OVT) more often, override at workspace level
};

export type PeppolParty = {
  endpointId: string;
  endpointScheme: string;
  legalName: string;
  vatNumber: string | null;
  street: string | null;
  postalCode: string | null;
  city: string | null;
  country: string;
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
};

// Maps BIS Billing 3.0 ICD scheme for the legal entity company ID. For
// Belgium we use 0208 (CBE/KBO) when the registration number is the
// 10-digit VAT-derivative; for other countries we omit schemeID, which
// is valid UBL.
const LEGAL_ENTITY_SCHEME_BY_COUNTRY: Record<string, string> = {
  BE: "0208",
  NL: "0106", // KvK
  DK: "0184",
  IT: "0211",
  AT: "9915",
  LU: "9938",
};

// 0208 expects the 10-digit Belgian enterprise number (CBE/KBO), not the
// VAT identifier with the "BE" prefix. Strip the country prefix when the
// supplier number starts with their ISO country code.
function legalEntityCompanyId(country: string, vat: string): string {
  const upper = vat.toUpperCase().replace(/[\s.]/g, "");
  if (country === "BE" && upper.startsWith("BE")) return upper.slice(2);
  if (upper.startsWith(country)) return upper.slice(country.length);
  return vat;
}

function partyXml(role: "AccountingSupplierParty" | "AccountingCustomerParty", p: PeppolParty): string {
  const country = p.country.toUpperCase();
  const legalEntityScheme = LEGAL_ENTITY_SCHEME_BY_COUNTRY[country] ?? null;
  return `<cac:${role}>
    <cac:Party>
      <cbc:EndpointID schemeID="${esc(p.endpointScheme)}">${esc(p.endpointId)}</cbc:EndpointID>
      <cac:PartyName>
        <cbc:Name>${esc(p.legalName)}</cbc:Name>
      </cac:PartyName>
      <cac:PostalAddress>
        ${p.street ? `<cbc:StreetName>${esc(p.street)}</cbc:StreetName>` : ""}
        ${p.city ? `<cbc:CityName>${esc(p.city)}</cbc:CityName>` : ""}
        ${p.postalCode ? `<cbc:PostalZone>${esc(p.postalCode)}</cbc:PostalZone>` : ""}
        <cac:Country>
          <cbc:IdentificationCode>${esc(country)}</cbc:IdentificationCode>
        </cac:Country>
      </cac:PostalAddress>
      ${
        p.vatNumber
          ? `<cac:PartyTaxScheme>
        <cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:PartyTaxScheme>`
          : ""
      }
      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${esc(p.legalName)}</cbc:RegistrationName>
        ${
          p.vatNumber
            ? legalEntityScheme
              ? `<cbc:CompanyID schemeID="${esc(legalEntityScheme)}">${esc(legalEntityCompanyId(country, p.vatNumber))}</cbc:CompanyID>`
              : `<cbc:CompanyID>${esc(p.vatNumber)}</cbc:CompanyID>`
            : ""
        }
      </cac:PartyLegalEntity>
      ${
        p.contactName || p.contactEmail || p.contactPhone
          ? `<cac:Contact>
        ${p.contactName ? `<cbc:Name>${esc(p.contactName)}</cbc:Name>` : ""}
        ${p.contactPhone ? `<cbc:Telephone>${esc(p.contactPhone)}</cbc:Telephone>` : ""}
        ${p.contactEmail ? `<cbc:ElectronicMail>${esc(p.contactEmail)}</cbc:ElectronicMail>` : ""}
      </cac:Contact>`
          : ""
      }
    </cac:Party>
  </cac:${role}>`;
}

export function deriveCustomerEndpoint(args: {
  vatNumber: string | null;
  country: string | null;
  fallbackEndpointId?: string | null;
  fallbackEndpointScheme?: string | null;
}): { endpointId: string; endpointScheme: string } | null {
  if (args.fallbackEndpointId && args.fallbackEndpointScheme) {
    return {
      endpointId: args.fallbackEndpointId,
      endpointScheme: args.fallbackEndpointScheme,
    };
  }
  if (!args.vatNumber || !args.country) return null;
  const scheme = VAT_SCHEME_BY_COUNTRY[args.country.toUpperCase()] ?? "9925";
  return { endpointId: args.vatNumber, endpointScheme: scheme };
}

export type PeppolValidationError = string;

export type PeppolBuildResult =
  | { ok: true; xml: string; warnings: string[] }
  | { ok: false; errors: PeppolValidationError[] };

export function buildInvoiceUbl(invoice: InvoiceWithRelations): PeppolBuildResult {
  const errors: PeppolValidationError[] = [];
  const warnings: string[] = [];

  const ws = invoice.workspace;
  if (!ws) {
    errors.push("Workspace details missing");
    return { ok: false, errors };
  }
  if (!ws.issuerLegalName) errors.push("Workspace issuer legal name is required");
  if (!ws.issuerCountry) errors.push("Workspace issuer country is required");
  if (!ws.issuerVatNumber) errors.push("Workspace issuer VAT number is required");
  if (!invoice.company) errors.push("Customer company is required");

  const supplierEndpointScheme =
    ws.peppolEndpointScheme ??
    (ws.issuerCountry
      ? VAT_SCHEME_BY_COUNTRY[ws.issuerCountry.toUpperCase()] ?? "9925"
      : null);
  const supplierEndpointId = ws.peppolEndpointId ?? ws.issuerVatNumber;

  if (!supplierEndpointId || !supplierEndpointScheme) {
    errors.push(
      "Workspace Peppol endpoint not configured (need VAT number or explicit endpoint)",
    );
  }

  const customerEndpoint = invoice.company
    ? deriveCustomerEndpoint({
        vatNumber: invoice.company.vatNumber,
        country: invoice.company.country,
      })
    : null;
  if (!customerEndpoint) {
    errors.push(
      "Customer Peppol endpoint cannot be derived (need VAT number + country)",
    );
  }

  if (invoice.lines.length === 0) errors.push("Invoice has no lines");

  if (errors.length > 0) return { ok: false, errors };

  const totals = computeInvoice(
    invoice.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const supplier: PeppolParty = {
    endpointId: supplierEndpointId!,
    endpointScheme: supplierEndpointScheme!,
    legalName: ws.issuerLegalName!,
    vatNumber: ws.issuerVatNumber,
    street: [ws.issuerAddressLine1, ws.issuerAddressLine2]
      .filter(Boolean)
      .join(", ") || null,
    postalCode: ws.issuerPostalCode,
    city: ws.issuerCity,
    country: ws.issuerCountry!,
    contactName: ws.issuerLegalName,
    contactEmail: ws.issuerEmail,
    contactPhone: ws.issuerPhone,
  };

  const customer: PeppolParty = {
    endpointId: customerEndpoint!.endpointId,
    endpointScheme: customerEndpoint!.endpointScheme,
    legalName: invoice.company!.name,
    vatNumber: invoice.company!.vatNumber,
    street: [invoice.company!.addressLine1, invoice.company!.addressLine2]
      .filter(Boolean)
      .join(", ") || null,
    postalCode: invoice.company!.postalCode,
    city: invoice.company!.city,
    country: invoice.company!.country ?? "BE",
    contactName: invoice.contact
      ? [invoice.contact.firstName, invoice.contact.lastName]
          .filter(Boolean)
          .join(" ")
      : null,
    contactEmail: invoice.contact?.email,
    contactPhone: invoice.contact?.phone,
  };

  if (!supplier.country) warnings.push("Supplier country missing — defaulted");
  if (!customer.country) warnings.push("Customer country missing — defaulted");

  const currency = invoice.currency.toUpperCase();
  const issueDate = invoice.issueDate;
  const dueDate = invoice.dueDate;
  const number = invoice.number;

  const linesXml = totals.lines
    .map((line, index) => {
      const lineExtension = fmtCents(line.subtotalCents);
      const unitPrice = (Number(line.unitPriceCents) / 100).toFixed(2);
      const vatRate = line.vatRate.toFixed(2);
      const taxCategory =
        line.vatRate === 0
          ? "Z"
          : line.vatRate < 21
            ? "AA"
            : "S";
      return `  <cac:InvoiceLine>
    <cbc:ID>${index + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">${line.quantity}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="${currency}">${lineExtension}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${esc(line.description)}</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>${taxCategory}</cbc:ID>
        <cbc:Percent>${vatRate}</cbc:Percent>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price>
      <cbc:PriceAmount currencyID="${currency}">${unitPrice}</cbc:PriceAmount>
    </cac:Price>
  </cac:InvoiceLine>`;
    })
    .join("\n");

  const taxSubtotalsXml = totals.vatByRate
    .map((b) => {
      const taxCategory = b.rate === 0 ? "Z" : b.rate < 21 ? "AA" : "S";
      return `    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="${currency}">${fmtCents(b.baseCents)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="${currency}">${fmtCents(b.vatCents)}</cbc:TaxAmount>
      <cac:TaxCategory>
        <cbc:ID>${taxCategory}</cbc:ID>
        <cbc:Percent>${b.rate.toFixed(2)}</cbc:Percent>
        <cac:TaxScheme>
          <cbc:ID>VAT</cbc:ID>
        </cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:fdc:peppol.eu:2017:poacc:billing:3.0</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>
  <cbc:ID>${esc(number)}</cbc:ID>
  <cbc:IssueDate>${esc(issueDate)}</cbc:IssueDate>
  <cbc:DueDate>${esc(dueDate)}</cbc:DueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  ${invoice.notes ? `<cbc:Note>${esc(invoice.notes)}</cbc:Note>` : ""}
  <cbc:DocumentCurrencyCode>${currency}</cbc:DocumentCurrencyCode>
  ${
    invoice.paymentTerms
      ? `<cac:PaymentTerms><cbc:Note>${esc(invoice.paymentTerms)}</cbc:Note></cac:PaymentTerms>`
      : ""
  }
  ${partyXml("AccountingSupplierParty", supplier)}
  ${partyXml("AccountingCustomerParty", customer)}
  ${
    ws.issuerIban
      ? `<cac:PaymentMeans>
    <cbc:PaymentMeansCode>30</cbc:PaymentMeansCode>
    <cbc:PaymentID>${esc(number)}</cbc:PaymentID>
    <cac:PayeeFinancialAccount>
      <cbc:ID>${esc(ws.issuerIban)}</cbc:ID>
      ${ws.issuerBic ? `<cac:FinancialInstitutionBranch><cbc:ID>${esc(ws.issuerBic)}</cbc:ID></cac:FinancialInstitutionBranch>` : ""}
    </cac:PayeeFinancialAccount>
  </cac:PaymentMeans>`
      : ""
  }
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="${currency}">${fmtCents(invoice.vatCents)}</cbc:TaxAmount>
${taxSubtotalsXml}
  </cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="${currency}">${fmtCents(invoice.subtotalCents)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="${currency}">${fmtCents(invoice.subtotalCents)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="${currency}">${fmtCents(invoice.totalCents)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="${currency}">${fmtCents(invoice.totalCents)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
${linesXml}
</Invoice>
`;

  return { ok: true, xml, warnings };
}
