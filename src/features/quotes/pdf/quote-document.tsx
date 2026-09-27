/* eslint-disable react/no-unknown-property */
import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { QuoteWithRelations } from "@/features/quotes/queries";
import { computeQuote } from "@/features/quotes/totals";
import { suggestVatRate } from "@/features/quotes/vat";
import { COUNTRY_NAMES } from "@/lib/countries";
import { formatCents, formatDateString } from "@/lib/format";

const styles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 10,
    padding: 40,
    color: "#0e1c16",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  brand: {
    fontSize: 16,
    fontFamily: "Helvetica-Bold",
    color: "#0e1c16",
  },
  small: {
    fontSize: 9,
    color: "#45524b",
    lineHeight: 1.4,
  },
  metaBlock: {
    flexDirection: "row",
    gap: 32,
    marginBottom: 16,
  },
  metaCol: {
    flex: 1,
  },
  label: {
    fontSize: 8,
    color: "#67746c",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  text: {
    fontSize: 10,
    color: "#0e1c16",
    lineHeight: 1.4,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
  },
  hr: {
    borderBottomWidth: 1,
    borderBottomColor: "#e5eae7",
    marginVertical: 12,
  },
  table: {
    marginTop: 12,
  },
  rowHead: {
    flexDirection: "row",
    backgroundColor: "#f3f7f5",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 2,
  },
  row: {
    flexDirection: "row",
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f7f5",
  },
  cellDesc: { flex: 4 },
  cellNum: { flex: 1, textAlign: "right" },
  totalsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  totalsLabel: {
    width: 140,
    textAlign: "right",
    color: "#45524b",
  },
  totalsValue: {
    width: 100,
    textAlign: "right",
    fontFamily: "Helvetica-Bold",
  },
  grandTotal: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingVertical: 8,
    paddingHorizontal: 8,
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#0e1c16",
  },
  footer: {
    marginTop: 32,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#e5eae7",
    fontSize: 9,
    color: "#45524b",
    lineHeight: 1.5,
  },
  scenarioBanner: {
    backgroundColor: "#f3f7f5",
    color: "#45524b",
    fontSize: 9,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginTop: 12,
    borderRadius: 2,
  },
});

export function QuoteDocument({ quote }: { quote: QuoteWithRelations }) {
  const ws = quote.workspace;

  const issuerLines = [
    ws?.issuerLegalName ?? ws?.name ?? "",
    ws?.issuerAddressLine1 ?? null,
    ws?.issuerAddressLine2 ?? null,
    [ws?.issuerPostalCode, ws?.issuerCity].filter(Boolean).join(" ") || null,
    ws?.issuerCountry
      ? COUNTRY_NAMES[ws.issuerCountry] ?? ws.issuerCountry
      : null,
  ].filter(Boolean) as string[];

  const customer = quote.company;
  const customerLines = customer
    ? ([
        customer.name,
        customer.addressLine1,
        customer.addressLine2,
        [customer.postalCode, customer.city].filter(Boolean).join(" ") || null,
        customer.country
          ? COUNTRY_NAMES[customer.country] ?? customer.country
          : null,
      ].filter(Boolean) as string[])
    : [];

  const totals = computeQuote(
    quote.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const suggestion = ws ? suggestVatRate(ws, customer) : null;
  const reverseCharge =
    suggestion?.scenario === "intra_eu_b2b_reverse_charge";
  const exportNote = suggestion?.scenario === "export_outside_eu";

  return (
    <Document
      title={`Quote ${quote.number}`}
      author={ws?.issuerLegalName ?? ws?.name ?? "Quote"}
    >
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>{ws?.issuerLegalName ?? ws?.name}</Text>
            {issuerLines.slice(1).map((line, i) => (
              <Text key={i} style={styles.small}>
                {line}
              </Text>
            ))}
            {ws?.issuerVatNumber && (
              <Text style={styles.small}>VAT: {ws.issuerVatNumber}</Text>
            )}
            {ws?.issuerEmail && (
              <Text style={styles.small}>{ws.issuerEmail}</Text>
            )}
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={[styles.brand, { fontSize: 24 }]}>QUOTE</Text>
            <Text style={styles.text}>{quote.number}</Text>
            <Text style={styles.small}>
              Issued: {formatDateString(quote.issueDate)}
            </Text>
            {quote.validUntil && (
              <Text style={styles.small}>
                Valid until: {formatDateString(quote.validUntil)}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.metaBlock}>
          <View style={styles.metaCol}>
            <Text style={styles.label}>Bill to</Text>
            {customerLines.length > 0 ? (
              customerLines.map((line, i) => (
                <Text
                  key={i}
                  style={i === 0 ? [styles.text, styles.bold] : styles.text}
                >
                  {line}
                </Text>
              ))
            ) : (
              <Text style={styles.small}>No customer set.</Text>
            )}
            {customer?.vatNumber && (
              <Text style={styles.small}>VAT: {customer.vatNumber}</Text>
            )}
          </View>
          {quote.title && (
            <View style={styles.metaCol}>
              <Text style={styles.label}>Subject</Text>
              <Text style={styles.text}>{quote.title}</Text>
            </View>
          )}
        </View>

        {(reverseCharge || exportNote) && (
          <View style={styles.scenarioBanner}>
            <Text>
              {reverseCharge
                ? "Intra-EU supply, VAT reverse-charged to recipient (BTW verlegd, art. 21 §2 W.BTW)."
                : "Export outside the EU — VAT 0%."}
            </Text>
          </View>
        )}

        <View style={styles.table}>
          <View style={styles.rowHead}>
            <Text style={[styles.cellDesc, styles.bold]}>Description</Text>
            <Text style={[styles.cellNum, styles.bold]}>Qty</Text>
            <Text style={[styles.cellNum, styles.bold]}>Unit</Text>
            <Text style={[styles.cellNum, styles.bold]}>VAT</Text>
            <Text style={[styles.cellNum, styles.bold]}>Total</Text>
          </View>
          {quote.lines.map((l, i) => {
            const t = totals.lines[i];
            return (
              <View key={l.id} style={styles.row}>
                <Text style={styles.cellDesc}>{l.description}</Text>
                <Text style={styles.cellNum}>{Number(l.quantity)}</Text>
                <Text style={styles.cellNum}>
                  {formatCents(l.unitPriceCents, quote.currency)}
                </Text>
                <Text style={styles.cellNum}>{Number(l.vatRate)}%</Text>
                <Text style={styles.cellNum}>
                  {t ? formatCents(t.totalCents, quote.currency) : "—"}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={{ marginTop: 12 }}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Subtotal</Text>
            <Text style={styles.totalsValue}>
              {formatCents(quote.subtotalCents, quote.currency)}
            </Text>
          </View>
          {totals.vatByRate.map((b) => (
            <View key={b.rate} style={styles.totalsRow}>
              <Text style={styles.totalsLabel}>
                VAT {b.rate}% on {formatCents(b.baseCents, quote.currency)}
              </Text>
              <Text style={styles.totalsValue}>
                {formatCents(b.vatCents, quote.currency)}
              </Text>
            </View>
          ))}
          <View style={styles.grandTotal}>
            <Text style={styles.totalsLabel}>Total</Text>
            <Text style={[styles.totalsValue, { fontSize: 12 }]}>
              {formatCents(quote.totalCents, quote.currency)}
            </Text>
          </View>
        </View>

        {quote.notes && (
          <>
            <View style={styles.hr} />
            <Text style={styles.label}>Notes</Text>
            <Text style={styles.text}>{quote.notes}</Text>
          </>
        )}

        <View style={styles.footer}>
          {ws?.issuerIban && (
            <Text>
              Payment: {ws.issuerIban}
              {ws.issuerBic ? ` · BIC ${ws.issuerBic}` : ""}
            </Text>
          )}
          {ws?.quoteFooterNote && <Text>{ws.quoteFooterNote}</Text>}
        </View>
      </Page>
    </Document>
  );
}
