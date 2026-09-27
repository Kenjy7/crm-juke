import { PageHeader } from "@/components/app/page-header";
import { CloseReasonsChart } from "@/features/analytics/components/close-reasons-chart";
import { CurrencySwitcher } from "@/features/analytics/components/currency-switcher";
import { ForecastChart } from "@/features/analytics/components/forecast-chart";
import { HeadlineCards } from "@/features/analytics/components/headline-cards";
import { PipelineByStage } from "@/features/analytics/components/pipeline-by-stage";
import { QuoteFunnel } from "@/features/analytics/components/quote-funnel";
import { TeamPerformance } from "@/features/analytics/components/team-performance";
import { TopCustomers } from "@/features/analytics/components/top-customers";
import { WonByMonthChart } from "@/features/analytics/components/won-by-month-chart";
import { loadAnalytics } from "@/features/analytics/queries";

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string }>;
}) {
  const sp = await searchParams;
  const data = await loadAnalytics({ currency: sp.currency });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Analytics"
        description="Snapshot of your pipeline, revenue, and conversion."
        actions={
          <CurrencySwitcher
            active={data.currency}
            available={data.availableCurrencies}
          />
        }
      />

      <HeadlineCards headline={data.headline} currency={data.currency} />

      <div className="grid gap-4 lg:grid-cols-2">
        <WonByMonthChart data={data.wonByMonth} currency={data.currency} />
        <ForecastChart forecast={data.forecast} currency={data.currency} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PipelineByStage
          rows={data.pipelineByStage}
          currency={data.currency}
        />
        <CloseReasonsChart
          rows={data.closeReasons}
          currency={data.currency}
        />
      </div>

      <TeamPerformance rows={data.team} currency={data.currency} />

      <div className="grid gap-4 lg:grid-cols-2">
        <QuoteFunnel rows={data.quotesByStatus} currency={data.currency} />
        <TopCustomers rows={data.topCustomers} currency={data.currency} />
      </div>
    </div>
  );
}
