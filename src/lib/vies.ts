import "server-only";

// EU VAT number format check — country code (2 letters) + 2-12 alphanumerics
const VAT_RE = /^[A-Z]{2}[0-9A-Z+*\-./]{2,14}$/;

export type ViesResult =
  | {
      ok: true;
      valid: boolean;
      countryCode: string;
      vatNumber: string;
      name: string | null;
      address: string | null;
    }
  | {
      ok: false;
      error: "invalid_format" | "service_unavailable" | "timeout";
    };

export function normalizeVat(input: string): string {
  return input.replace(/[\s.\-/]/g, "").toUpperCase();
}

export async function viesLookup(input: string): Promise<ViesResult> {
  const cleaned = normalizeVat(input);
  if (!VAT_RE.test(cleaned)) {
    return { ok: false, error: "invalid_format" };
  }

  const country = cleaned.slice(0, 2);
  const number = cleaned.slice(2);

  try {
    const res = await fetch(
      `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${country}/vat/${number}`,
      {
        signal: AbortSignal.timeout(8000),
        headers: { Accept: "application/json" },
      },
    );

    if (!res.ok) {
      return { ok: false, error: "service_unavailable" };
    }

    const data = (await res.json()) as {
      isValid?: boolean;
      countryCode?: string;
      vatNumber?: string;
      name?: string;
      address?: string;
    };

    return {
      ok: true,
      valid: data.isValid === true,
      countryCode: data.countryCode ?? country,
      vatNumber: data.vatNumber ?? number,
      name:
        data.name && data.name.trim() !== "---" && data.name.trim() !== ""
          ? data.name.trim()
          : null,
      address:
        data.address && data.address.trim() !== "---" && data.address.trim() !== ""
          ? data.address.trim()
          : null,
    };
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") {
      return { ok: false, error: "timeout" };
    }
    return { ok: false, error: "service_unavailable" };
  }
}
