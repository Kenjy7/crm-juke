import type { Company } from "@/lib/db/schema";

export type PeppolCheck = {
  ready: boolean;
  missing: { field: string; label: string }[];
  satisfied: { label: string }[];
};

export function peppolReadiness(c: Company): PeppolCheck {
  const checks: { ok: boolean; label: string; field: string }[] = [
    {
      ok: !!c.name && c.name.trim().length > 0,
      label: "Legal name",
      field: "name",
    },
    {
      ok: !!c.vatNumber && c.vatNumber.trim().length > 0,
      label: "VAT number",
      field: "vatNumber",
    },
    {
      ok: !!c.country,
      label: "Country",
      field: "country",
    },
    {
      ok: !!c.addressLine1,
      label: "Street",
      field: "addressLine1",
    },
    {
      ok: !!c.postalCode,
      label: "Postal code",
      field: "postalCode",
    },
    {
      ok: !!c.city,
      label: "City",
      field: "city",
    },
  ];

  return {
    ready: checks.every((c) => c.ok),
    missing: checks
      .filter((c) => !c.ok)
      .map(({ field, label }) => ({ field, label })),
    satisfied: checks.filter((c) => c.ok).map(({ label }) => ({ label })),
  };
}
