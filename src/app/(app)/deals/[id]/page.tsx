import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { EmailDrafter } from "@/features/ai/components/email-drafter";
import { RecordSummaryPanel } from "@/features/ai/components/record-summary-panel";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { DealFormDialog } from "@/features/deals/components/deal-form-dialog";
import { StageBadge } from "@/features/deals/components/stage-badge";
import { getDeal } from "@/features/deals/queries";
import { NotesSection } from "@/features/notes/components/notes-section";
import { listNotesFor } from "@/features/notes/queries";
import { isAiConfigured } from "@/lib/ai/client";
import { formatCents, formatDateString } from "@/lib/format";

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [row, companies, contacts] = await Promise.all([
    getDeal(id),
    listCompaniesForSelect(),
    listContactsForSelect(),
  ]);
  if (!row) notFound();

  const { deal, company, contact } = row;
  const [notes, activities] = await Promise.all([
    listNotesFor("deal", deal.id),
    listActivitiesFor("deal", deal.id),
  ]);
  const contactName = contact
    ? [contact.firstName, contact.lastName].filter(Boolean).join(" ")
    : null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/deals" />}
        >
          <ArrowLeft className="size-4" />
          All deals
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {deal.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <StageBadge stage={deal.stage} />
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {formatCents(deal.valueCents, deal.currency)}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <EmailDrafter
              dealId={deal.id}
              contactId={deal.contactId ?? null}
              companyId={deal.companyId ?? null}
              configured={isAiConfigured()}
            />
            <DealFormDialog
              mode="edit"
              deal={deal}
              companies={companies}
              contacts={contacts}
            >
              <Button variant="outline">
                <Pencil className="size-4" />
                Edit
              </Button>
            </DealFormDialog>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Linked</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <DetailRow
              label="Company"
              value={
                company ? (
                  <Link
                    href={`/companies/${company.id}`}
                    className="hover:underline"
                  >
                    {company.name}
                  </Link>
                ) : null
              }
            />
            <DetailRow
              label="Contact"
              value={
                contact && contactName ? (
                  <Link
                    href={`/contacts/${contact.id}`}
                    className="hover:underline"
                  >
                    {contactName}
                  </Link>
                ) : null
              }
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Timeline</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <DetailRow
              label="Expected close"
              value={formatDateString(deal.expectedCloseDate)}
            />
            <DetailRow
              label="Created"
              value={formatDateString(deal.createdAt.toISOString())}
            />
            <DetailRow
              label="Last updated"
              value={formatDateString(deal.updatedAt.toISOString())}
            />
          </CardContent>
        </Card>

        <div className="md:col-span-2">
          <RecordSummaryPanel
            type="deal"
            id={deal.id}
            configured={isAiConfigured()}
          />
        </div>

        <div className="md:col-span-2">
          <NotesSection
            relatedType="deal"
            relatedId={deal.id}
            notes={notes}
          />
        </div>

        <div className="md:col-span-2">
          <ActivityTimeline activities={activities} />
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
