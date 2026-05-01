// Invoice totals — pure money math, computed identically on server and client.
// All amounts are stored as bigint cents to avoid float drift.

import { parseAmountToCents } from "@/lib/format";
import type { InvoiceLineValues } from "./schemas";

function parseQuantity(v: string): number | null {
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function parseRate(v: string): number | null {
  const n = Number(v.trim().replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

export type ComputedInvoiceLine = {
  description: string;
  quantity: number;
  unitPriceCents: bigint;
  vatRate: number;
  subtotalCents: bigint;
  vatCents: bigint;
  totalCents: bigint;
};

export type ComputedInvoice = {
  lines: ComputedInvoiceLine[];
  subtotalCents: bigint;
  vatCents: bigint;
  totalCents: bigint;
  vatByRate: { rate: number; baseCents: bigint; vatCents: bigint }[];
};

function roundCents(value: number): bigint {
  return BigInt(Math.round(value));
}

export function computeInvoice(lines: InvoiceLineValues[]): ComputedInvoice {
  const computed: ComputedInvoiceLine[] = [];
  let subtotal = 0n;
  let vatSum = 0n;
  const buckets = new Map<number, { baseCents: bigint; vatCents: bigint }>();

  for (const l of lines) {
    const qty = parseQuantity(l.quantity);
    const unit = parseAmountToCents(l.unitPrice);
    const rate = parseRate(l.vatRate);

    if (qty === null || unit === null || rate === null) continue;

    const lineSubtotal = roundCents(Number(unit) * qty);
    const lineVat = roundCents(Number(lineSubtotal) * (rate / 100));
    const lineTotal = lineSubtotal + lineVat;

    computed.push({
      description: l.description,
      quantity: qty,
      unitPriceCents: unit,
      vatRate: rate,
      subtotalCents: lineSubtotal,
      vatCents: lineVat,
      totalCents: lineTotal,
    });

    subtotal += lineSubtotal;
    vatSum += lineVat;

    const bucket = buckets.get(rate) ?? { baseCents: 0n, vatCents: 0n };
    bucket.baseCents += lineSubtotal;
    bucket.vatCents += lineVat;
    buckets.set(rate, bucket);
  }

  const vatByRate = [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([rate, b]) => ({ rate, ...b }));

  return {
    lines: computed,
    subtotalCents: subtotal,
    vatCents: vatSum,
    totalCents: subtotal + vatSum,
    vatByRate,
  };
}
