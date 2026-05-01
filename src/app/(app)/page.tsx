import { getDailyBriefing } from "@/features/dashboard/briefing";
import { DailyBriefing } from "@/features/dashboard/components/daily-briefing";
import { listRecentActivity } from "@/features/dashboard/queries";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";
import { StatsCards } from "@/features/dashboard/components/stats-cards";
import { UpcomingTasks } from "@/features/dashboard/components/upcoming-tasks";
import { listDeals } from "@/features/deals/queries";
import { listTasks } from "@/features/tasks/queries";
import { requireWorkspace } from "@/lib/auth";
import { formatCents } from "@/lib/format";

function greetingFor(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

const DAY_MS = 86_400_000;

function summarySentence(args: {
  openDeals: number;
  pipelineCents: bigint;
  tasksDue: number;
}) {
  if (args.openDeals === 0 && args.tasksDue === 0) {
    return "No active deals or tasks yet.";
  }
  const parts: string[] = [];
  if (args.openDeals > 0) {
    parts.push(
      `${args.openDeals} active ${args.openDeals === 1 ? "deal" : "deals"}`,
    );
    parts.push(`${formatCents(args.pipelineCents)} in pipeline`);
  }
  if (args.tasksDue > 0) {
    parts.push(
      `${args.tasksDue} ${args.tasksDue === 1 ? "task" : "tasks"} due this week`,
    );
  }
  return parts.join(" · ");
}

export default async function DashboardPage() {
  const { workspaceName } = await requireWorkspace();

  const [dealRows, taskRows, activityRows, briefing] = await Promise.all([
    listDeals(),
    listTasks(),
    listRecentActivity(15),
    getDailyBriefing(),
  ]);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfWeek = new Date(now.getTime() + 7 * DAY_MS);

  const openDeals = dealRows.filter(
    ({ deal }) => deal.stage !== "won" && deal.stage !== "lost",
  );
  const pipelineValueCents = openDeals.reduce(
    (sum, { deal }) => sum + deal.valueCents,
    0n,
  );
  const wonThisMonthCents = dealRows
    .filter(
      ({ deal }) =>
        deal.stage === "won" && deal.updatedAt >= startOfMonth,
    )
    .reduce((sum, { deal }) => sum + deal.valueCents, 0n);

  const upcoming = taskRows
    .filter(({ task }) => {
      if (task.completed) return false;
      if (!task.dueDate) return false;
      const due = new Date(task.dueDate + "T00:00:00");
      return due <= endOfWeek;
    })
    .slice(0, 8);

  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-1">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
          {workspaceName}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {summarySentence({
            openDeals: openDeals.length,
            pipelineCents: pipelineValueCents,
            tasksDue: upcoming.length,
          })}
        </p>
      </div>

      <StatsCards
        openDealCount={openDeals.length}
        pipelineValueCents={pipelineValueCents}
        wonThisMonthCents={wonThisMonthCents}
        tasksDueCount={upcoming.length}
      />

      <DailyBriefing briefing={briefing} greeting={greetingFor()} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <UpcomingTasks rows={upcoming} />
        <RecentActivity rows={activityRows} />
      </div>
    </div>
  );
}
