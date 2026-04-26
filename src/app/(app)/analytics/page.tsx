import { HeadlineCards } from "@/features/analytics/components/headline-cards";
import { PipelineByStage } from "@/features/analytics/components/pipeline-by-stage";
import { QuoteFunnel } from "@/features/analytics/components/quote-funnel";
import { TopCustomers } from "@/features/analytics/components/top-customers";
import { WonByMonthChart } from "@/features/analytics/components/won-by-month-chart";
import { loadAnalytics } from "@/features/analytics/queries";

export default async function AnalyticsPage() {
  const data = await loadAnalytics();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Analytics</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Snapshot of your pipeline, revenue, and conversion.
        </p>
      </div>

      <HeadlineCards headline={data.headline} currency={data.currency} />

      <div className="grid gap-4 lg:grid-cols-2">
        <WonByMonthChart data={data.wonByMonth} currency={data.currency} />
        <PipelineByStage
          rows={data.pipelineByStage}
          currency={data.currency}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <QuoteFunnel rows={data.quotesByStatus} currency={data.currency} />
        <TopCustomers rows={data.topCustomers} currency={data.currency} />
      </div>
    </div>
  );
}
