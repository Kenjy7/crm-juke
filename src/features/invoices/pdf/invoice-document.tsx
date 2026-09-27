import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { InvoiceWithRelations } from "@/features/invoices/queries";
import { computeInvoice } from "@/features/invoices/totals";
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
  paidStamp: {
    backgroundColor: "#eef4f1",
    color: "#0c6b50",
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 4,
    alignSelf: "flex-start",
    marginTop: 6,
  },
});

export function InvoiceDocument({
  invoice,
}: {
  invoice: InvoiceWithRelations;
}) {
  const ws = invoice.workspace;

  const issuerLines = [
    ws?.issuerLegalName ?? ws?.name ?? "",
    ws?.issuerAddressLine1 ?? null,
    ws?.issuerAddressLine2 ?? null,
    [ws?.issuerPostalCode, ws?.issuerCity].filter(Boolean).join(" ") || null,
    ws?.issuerCountry
      ? COUNTRY_NAMES[ws.issuerCountry] ?? ws.issuerCountry
      : null,
  ].filter(Boolean) as string[];

  const customer = invoice.company;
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

  const totals = computeInvoice(
    invoice.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const isPaid = invoice.status === "paid";

  return (
    <Document
      title={`Invoice ${invoice.number}`}
      author={ws?.issuerLegalName ?? ws?.name ?? "Invoice"}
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
            <Text style={[styles.brand, { fontSize: 24 }]}>INVOICE</Text>
            <Text style={styles.text}>{invoice.number}</Text>
            <Text style={styles.small}>
              Issued: {formatDateString(invoice.issueDate)}
            </Text>
            <Text style={styles.small}>
              Due: {formatDateString(invoice.dueDate)}
            </Text>
            {isPaid && <Text style={styles.paidStamp}>PAID</Text>}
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
          {invoice.title && (
            <View style={styles.metaCol}>
              <Text style={styles.label}>Subject</Text>
              <Text style={styles.text}>{invoice.title}</Text>
            </View>
          )}
        </View>

        <View style={styles.table}>
          <View style={styles.rowHead}>
            <Text style={[styles.cellDesc, styles.bold]}>Description</Text>
            <Text style={[styles.cellNum, styles.bold]}>Qty</Text>
            <Text style={[styles.cellNum, styles.bold]}>Unit</Text>
            <Text style={[styles.cellNum, styles.bold]}>VAT</Text>
            <Text style={[styles.cellNum, styles.bold]}>Total</Text>
          </View>
          {invoice.lines.map((l, i) => {
            const t = totals.lines[i];
            return (
              <View key={l.id} style={styles.row}>
                <Text style={styles.cellDesc}>{l.description}</Text>
                <Text style={styles.cellNum}>{Number(l.quantity)}</Text>
                <Text style={styles.cellNum}>
                  {formatCents(l.unitPriceCents, invoice.currency)}
                </Text>
                <Text style={styles.cellNum}>{Number(l.vatRate)}%</Text>
                <Text style={styles.cellNum}>
                  {t ? formatCents(t.totalCents, invoice.currency) : "—"}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={{ marginTop: 12 }}>
          <View style={styles.totalsRow}>
            <Text style={styles.totalsLabel}>Subtotal</Text>
            <Text style={styles.totalsValue}>
              {formatCents(invoice.subtotalCents, invoice.currency)}
            </Text>
          </View>
          {totals.vatByRate.map((b) => (
            <View key={b.rate} style={styles.totalsRow}>
              <Text style={styles.totalsLabel}>
                VAT {b.rate}% on {formatCents(b.baseCents, invoice.currency)}
              </Text>
              <Text style={styles.totalsValue}>
                {formatCents(b.vatCents, invoice.currency)}
              </Text>
            </View>
          ))}
          <View style={styles.grandTotal}>
            <Text style={styles.totalsLabel}>Total due</Text>
            <Text style={[styles.totalsValue, { fontSize: 12 }]}>
              {formatCents(invoice.totalCents, invoice.currency)}
            </Text>
          </View>
        </View>

        {invoice.paymentTerms && (
          <Text style={[styles.small, { marginTop: 12 }]}>
            Payment terms: {invoice.paymentTerms}
          </Text>
        )}

        {invoice.notes && (
          <>
            <View style={styles.hr} />
            <Text style={styles.label}>Notes</Text>
            <Text style={styles.text}>{invoice.notes}</Text>
          </>
        )}

        <View style={styles.footer}>
          {ws?.issuerIban && (
            <Text>
              Payment: {ws.issuerIban}
              {ws.issuerBic ? ` · BIC ${ws.issuerBic}` : ""}
              {invoice.number ? ` · ref ${invoice.number}` : ""}
            </Text>
          )}
          {ws?.quoteFooterNote && <Text>{ws.quoteFooterNote}</Text>}
        </View>
      </Page>
    </Document>
  );
}
