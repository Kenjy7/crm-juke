import { Plus, Users } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { SegmentFormDialog } from "@/features/segments/components/segment-form-dialog";
import { SegmentsTable } from "@/features/segments/components/segments-table";
import { getSegmentCounts, listSegments } from "@/features/segments/queries";
import type { SegmentRule } from "@/features/segments/schemas";
import { listTags } from "@/features/tags/queries";

export default async function SegmentsPage() {
  const [segments, tags] = await Promise.all([listSegments(), listTags()]);

  const counts = await getSegmentCounts(
    segments.map((s) => ({
      id: s.id,
      match: s.match,
      rules: s.rules as SegmentRule[],
    })),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Segments"
        description="Groups of contacts, built from tags, industry, deals, revenue and behaviour. Campaigns and nurture sequences mail a segment."
        actions={
          <SegmentFormDialog mode="create" tags={tags}>
            <Button>
              <Plus className="size-4" />
              New segment
            </Button>
          </SegmentFormDialog>
        }
      />

      {segments.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No segments yet"
          description="Start with something simple — customers in one industry, or leads you haven't spoken to in a while."
          action={
            <SegmentFormDialog mode="create" tags={tags}>
              <Button variant="outline">
                <Plus className="size-4" />
                Create your first segment
              </Button>
            </SegmentFormDialog>
          }
        />
      ) : (
        <SegmentsTable
          segments={segments}
          counts={Object.fromEntries(counts)}
          tags={tags}
        />
      )}
    </div>
  );
}
