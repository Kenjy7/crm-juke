import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listSegments } from "@/features/segments/queries";
import { EnrollmentsPanel } from "@/features/sequences/components/enrollments-panel";
import { SequenceFormDialog } from "@/features/sequences/components/sequence-form-dialog";
import { StepsEditor } from "@/features/sequences/components/steps-editor";
import {
  getSequence,
  listEnrollments,
  listSteps,
} from "@/features/sequences/queries";

export default async function SequenceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sequence = await getSequence(id);
  if (!sequence) notFound();

  const [steps, enrollments, segments, contacts] = await Promise.all([
    listSteps(id),
    listEnrollments(id),
    listSegments(),
    listContactsForSelect(),
  ]);

  const segmentName = sequence.segmentId
    ? (segments.find((s) => s.id === sequence.segmentId)?.name ?? null)
    : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link
            href="/marketing/sequences"
            className="inline-flex items-center gap-1 hover:underline"
          >
            <ArrowLeft className="size-3" />
            Sequences
          </Link>
        }
        title={sequence.name}
        description={
          sequence.description ??
          (segmentName
            ? `Segment: ${segmentName}${sequence.autoEnroll ? " · auto-enrolling" : ""}`
            : "Contacts are added by hand.")
        }
        badges={
          <Badge variant={sequence.enabled ? "default" : "outline"}>
            {sequence.enabled ? "Active" : "Paused"}
          </Badge>
        }
        actions={
          <SequenceFormDialog mode="edit" sequence={sequence} segments={segments}>
            <Button variant="outline">
              <Pencil className="size-4" />
              Edit settings
            </Button>
          </SequenceFormDialog>
        }
      />

      <StepsEditor sequenceId={sequence.id} steps={steps} />

      <EnrollmentsPanel
        sequenceId={sequence.id}
        hasSegment={Boolean(sequence.segmentId)}
        rows={enrollments}
        contacts={contacts}
      />
    </div>
  );
}
