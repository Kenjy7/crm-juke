import { AlertTriangle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs, type FilterTab } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SECTOR_LABELS, type Sector } from "@/features/outreach/schemas";
import { getOutreachStats, type OutreachStats } from "@/features/outreach/stats";
import {
  bounceWarning,
  formatRatio,
  PERIOD_LABELS,
  PERIODS,
  type Period,
  type Ratio,
} from "@/features/outreach/stats-rules";
import { cn } from "@/lib/utils";

const weekFormatter = new Intl.DateTimeFormat("nl-BE", { day: "2-digit", month: "short" });
const euroFormatter = new Intl.NumberFormat("nl-BE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro = (cents: bigint) => euroFormatter.format(Number(cents) / 100);

export default async function OutreachStatsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const params = await searchParams;
  const period: Period = PERIODS.find((p) => p === params.period) ?? "90";
  const stats = await getOutreachStats(period);
  const warning = bounceWarning(stats.bounceRatio.numerator, stats.mailed);

  const tabs: FilterTab[] = PERIODS.map((p) => ({
    value: p,
    label: PERIOD_LABELS[p],
    href: p === "90" ? "/leads/outreach/stats" : `/leads/outreach/stats?period=${p}`,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/leads/outreach" />}>
          <ArrowLeft className="size-4" />
          Outreach
        </Button>
      </div>
      <PageHeader
        eyebrow="Outreach"
        title="Statistics"
        description="Who answers, and after which mail. Leads count in the period their first mail went out; out-of-office and bounces never count as an answer. No opens: there is no tracking pixel. Percentages appear from 20 leads per group."
      />
      <FilterTabs items={tabs} active={period} />

      {warning && (
        <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2.5 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-700 dark:text-red-400" />
          <span>
            <span className="font-medium">
              Bounces above 3% ({formatRatio(stats.bounceRatio)}).
            </span>{" "}
            That hurts the sender reputation of the whole domain. Check the addresses before approving, and pause
            sending if it keeps up.
          </span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Leads mailed" value={String(stats.mailed)} />
        <StatCard label="Answer ratio" value={formatRatio(stats.answerRatio)} sub="≥ 1 real answer" />
        <StatCard label="Positive" value={formatRatio(stats.positiveRatio)} sub="interest or a question" />
        <StatCard
          label="Bounced / opted out"
          value={`${formatRatio(stats.bounceRatio)} · ${formatRatio(stats.optOutRatio)}`}
          tone={warning ? "warn" : undefined}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Per week</CardTitle>
          <CardDescription>First mails, follow-ups and answers, by the week they happened.</CardDescription>
        </CardHeader>
        <CardContent>
          <WeeklyChart weeks={stats.weeks} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Funnel</CardTitle>
          <CardDescription>
            Mailed → answer → meeting → quote → won, with the deal value. A deal further along counts for the
            stages before it; how far a lost deal got isn&apos;t recorded.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Funnel steps={stats.funnel} />
        </CardContent>
      </Card>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <SplitCard
          title="Per sector"
          description="There are no mail templates — every mail is written per lead — so the sector is where the angle differs."
          rows={stats.bySector.map((r) => ({ ...r, key: SECTOR_LABELS[r.key as Sector] ?? r.key }))}
        />
        <SplitCard title="Per pain point" description="The strongest signal the AI mailed about." rows={stats.byPainPoint} />
        <SplitCard
          title="Per step"
          description="At which mail of the sequence the answer came."
          rows={stats.byStep}
          hidePositive
        />
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "warn" }) {
  return (
    <Card className={cn(tone === "warn" && "border-red-500/40")}>
      <CardContent className="flex flex-col gap-1 py-4">
        <span className="text-muted-foreground text-xs">{label}</span>
        <span className="text-lg font-semibold tabular-nums">{value}</span>
        {sub && <span className="text-muted-foreground text-xs">{sub}</span>}
      </CardContent>
    </Card>
  );
}

function WeeklyChart({ weeks }: { weeks: OutreachStats["weeks"] }) {
  if (weeks.length === 0) return <EmptyStateInline title="Nothing sent in this period yet." />;
  const max = Math.max(...weeks.map((w) => Math.max(w.firstMails + w.followUps, w.answers)), 1);
  const height = (n: number) => `${Math.round((n / max) * 100)}%`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-36 items-end gap-2 overflow-x-auto pb-1">
        {weeks.map((w) => (
          <div key={w.week} className="flex min-w-10 flex-1 flex-col items-center gap-1" title={`Week of ${w.week}: ${w.firstMails} first mails, ${w.followUps} follow-ups, ${w.answers} answers`}>
            <div className="flex h-full w-full items-end justify-center gap-0.5">
              <div className="flex w-3 flex-col justify-end self-stretch">
                {w.followUps > 0 && <div className="w-full rounded-t-sm bg-sky-300 dark:bg-sky-800" style={{ height: height(w.followUps) }} />}
                {w.firstMails > 0 && <div className={cn("w-full bg-sky-600 dark:bg-sky-500", w.followUps === 0 && "rounded-t-sm")} style={{ height: height(w.firstMails) }} />}
              </div>
              {w.answers > 0 && <div className="w-3 self-end rounded-t-sm bg-emerald-500" style={{ height: height(w.answers) }} />}
            </div>
            <span className="text-muted-foreground text-[10px] whitespace-nowrap tabular-nums">
              {weekFormatter.format(new Date(`${w.week}T12:00:00`))}
            </span>
          </div>
        ))}
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <Legend className="bg-sky-600 dark:bg-sky-500" label="First mails" />
        <Legend className="bg-sky-300 dark:bg-sky-800" label="Follow-ups" />
        <Legend className="bg-emerald-500" label="Answers" />
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("size-2.5 rounded-sm", className)} />
      {label}
    </span>
  );
}

function Funnel({ steps }: { steps: OutreachStats["funnel"] }) {
  const max = Math.max(...steps.map((s) => s.count), 1);
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s) => (
        <li key={s.label} className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
          <span>{s.label}</span>
          <div className="bg-muted h-5 overflow-hidden rounded">
            <div
              className="bg-primary/70 h-full rounded"
              style={{ width: `${Math.max((s.count / max) * 100, s.count > 0 ? 2 : 0)}%` }}
            />
          </div>
          <span className="text-muted-foreground tabular-nums">
            {s.count}
            {s.valueCents > 0n && ` · ${euro(s.valueCents)}`}
          </span>
        </li>
      ))}
    </ol>
  );
}

function SplitCard({
  title,
  description,
  rows,
  hidePositive = false,
}: {
  title: string;
  description: string;
  rows: { key: string; answered: Ratio; positive: Ratio }[];
  hidePositive?: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No data in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Group</TableHead>
                <TableHead>Answered</TableHead>
                {!hidePositive && <TableHead>Positive</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.key}>
                  <TableCell className="max-w-44 truncate" title={r.key}>
                    {r.key}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap tabular-nums">{formatRatio(r.answered)}</TableCell>
                  {!hidePositive && (
                    <TableCell className="text-sm whitespace-nowrap tabular-nums">{formatRatio(r.positive)}</TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
