import { Plus, Workflow } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { listSegments } from "@/features/segments/queries";
import { SequenceFormDialog } from "@/features/sequences/components/sequence-form-dialog";
import { SequencesTable } from "@/features/sequences/components/sequences-table";
import { listSequences } from "@/features/sequences/queries";

export default async function SequencesPage() {
  const [sequences, segments] = await Promise.all([
    listSequences(),
    listSegments(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Nurture sequences"
        description="Follow up leads on a schedule — a few useful emails spread over weeks, which stop as soon as someone replies or buys."
        actions={
          <SequenceFormDialog mode="create" segments={segments}>
            <Button>
              <Plus className="size-4" />
              New sequence
            </Button>
          </SequenceFormDialog>
        }
      />

      {sequences.length === 0 ? (
        <EmptyState
          icon={Workflow}
          title="No sequences yet"
          description="Set up one track for new leads: an intro, a case study a few days later, and a check-in after a week."
          action={
            <SequenceFormDialog mode="create" segments={segments}>
              <Button variant="outline">
                <Plus className="size-4" />
                Create your first sequence
              </Button>
            </SequenceFormDialog>
          }
        />
      ) : (
        <SequencesTable rows={sequences} />
      )}
    </div>
  );
}
