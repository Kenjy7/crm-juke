import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RecurringActions } from "@/features/recurring/components/recurring-actions";
import { getRecurring } from "@/features/recurring/queries";
import { formatCents, formatDateString } from "@/lib/format";

const INTERVAL_LABEL: Record<string, string> = {
  weekly: "weekly",
  monthly: "monthly",
  quarterly: "quarterly",
  yearly: "yearly",
};

export default async function RecurringDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const template = await getRecurring(id);
  if (!template) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/recurring" />}
        >
          <ArrowLeft className="size-4" />
          All recurring
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tight">
                {template.title ?? "Untitled"}
              </h1>
              <Badge
                variant={
                  template.status === "active"
                    ? "default"
                    : template.status === "paused"
                      ? "outline"
                      : "secondary"
                }
              >
                {template.status}
              </Badge>
            </div>
            <p className="text-muted-foreground text-sm">
              Issued every {template.intervalCount}{" "}
              {INTERVAL_LABEL[template.interval] ?? template.interval}
              {template.intervalCount > 1 ? "s" : ""} · {template.issuedCount}{" "}
              issued so far
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/recurring/${template.id}/edit`} />}
            >
              <Pencil className="size-4" />
              Edit
            </Button>
            <RecurringActions id={template.id} status={template.status} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {template.company ? (
              <Link
                href={`/companies/${template.company.id}`}
                className="font-medium hover:underline"
              >
                {template.company.name}
              </Link>
            ) : (
              <p className="text-muted-foreground">No customer</p>
            )}
            {template.contact && (
              <p className="text-muted-foreground mt-1">
                {[template.contact.firstName, template.contact.lastName]
                  .filter(Boolean)
                  .join(" ")}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Schedule</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <Row label="Start" value={formatDateString(template.startDate)} />
            <Row
              label="Next run"
              value={formatDateString(template.nextRunDate)}
            />
            <Row
              label="End"
              value={
                template.endDate ? formatDateString(template.endDate) : "—"
              }
            />
            <Row
              label="Last run"
              value={
                template.lastRunAt
                  ? formatDateString(
                      template.lastRunAt.toISOString().slice(0, 10),
                    )
                  : "—"
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Per invoice</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="font-mono text-2xl font-semibold tabular-nums">
              {formatCents(template.totalCents, template.currency)}
            </p>
            <p className="text-muted-foreground mt-1 text-xs">
              VAT {formatCents(template.vatCents, template.currency)} on{" "}
              {formatCents(template.subtotalCents, template.currency)}
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Lines</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="py-2 pr-3 font-medium">Description</th>
                <th className="py-2 pr-3 font-medium text-right">Qty</th>
                <th className="py-2 pr-3 font-medium text-right">
                  Unit price
                </th>
                <th className="py-2 pr-3 font-medium text-right">VAT %</th>
              </tr>
            </thead>
            <tbody>
              {template.lines.map((l) => (
                <tr key={l.id} className="border-border/60 border-t">
                  <td className="py-2 pr-3">{l.description}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {Number(l.quantity)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {formatCents(l.unitPriceCents, template.currency)}
                  </td>
                  <td className="py-2 pr-3 text-right tabular-nums">
                    {Number(l.vatRate)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {template.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground whitespace-pre-wrap text-sm">
              {template.notes}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
