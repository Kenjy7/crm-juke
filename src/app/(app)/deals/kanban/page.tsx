import { KanbanBoard } from "@/features/deals/components/kanban-board";
import { listDealsByStage } from "@/features/deals/queries";

export default async function KanbanPage() {
  const rows = await listDealsByStage();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">Pipeline</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Drag deals between columns to update their stage.
        </p>
      </div>

      <KanbanBoard rows={rows} />
    </div>
  );
}
