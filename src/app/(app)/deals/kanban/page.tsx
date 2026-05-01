import Link from "next/link";
import { Button } from "@/components/ui/button";
import { KanbanBoard } from "@/features/deals/components/kanban-board";
import { listDealsByStage } from "@/features/deals/queries";
import { getDefaultPipeline } from "@/features/pipelines/queries";

export default async function KanbanPage() {
  const [rows, pipeline] = await Promise.all([
    listDealsByStage(),
    getDefaultPipeline(),
  ]);

  const stages = pipeline?.stages ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Pipeline</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {pipeline
              ? `Drag deals between columns of "${pipeline.name}".`
              : "No default pipeline yet — set one up in settings."}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          render={<Link href="/settings/pipelines">Manage pipelines</Link>}
        />
      </div>

      <KanbanBoard rows={rows} stages={stages} />
    </div>
  );
}
