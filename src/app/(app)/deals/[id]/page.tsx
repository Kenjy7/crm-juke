import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { EmailDrafter } from "@/features/ai/components/email-drafter";
import { RecordSummaryPanel } from "@/features/ai/components/record-summary-panel";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listMembersForSelect } from "@/features/members/queries";
import { CustomFieldsDisplay } from "@/features/custom-fields/components/custom-fields-section";
import { listDefinitionsFor } from "@/features/custom-fields/queries";
import { AttachmentsCard } from "@/features/attachments/components/attachments-card";
import { listAttachmentsFor } from "@/features/attachments/queries";
import { isStorageConfigured } from "@/lib/supabase/admin";
import { MeetingsList } from "@/features/meetings/components/meetings-list";
import { listMeetingsFor } from "@/features/meetings/queries";
import { DealFormDialog } from "@/features/deals/components/deal-form-dialog";
import { DealStageMenu } from "@/features/deals/components/deal-stage-menu";
import { StageBadge } from "@/features/deals/components/stage-badge";
import { getDeal } from "@/features/deals/queries";
import { NotesSection } from "@/features/notes/components/notes-section";
import { listNotesFor } from "@/features/notes/queries";
import { EntityTags } from "@/features/tags/components/entity-tags";
import { InvoiceFromHoursButton } from "@/features/time/components/invoice-from-hours-button";
import { getDealTimeSummary } from "@/features/time/queries";
import { isAiConfigured } from "@/lib/ai/client";
import { isOpenAiConfigured } from "@/lib/ai/openai";
import { formatCents, formatDateString } from "@/lib/format";

export default async function DealDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [row, companies, contacts, members] = await Promise.all([
    getDeal(id),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listMembersForSelect(),
  ]);
  if (!row) notFound();

  const { deal, company, contact } = row;
  const [
    notes,
    activities,
    timeSummary,
    customFieldDefinitions,
    attachments,
    meetings,
  ] = await Promise.all([
    listNotesFor("deal", deal.id),
    listActivitiesFor("deal", deal.id),
    getDealTimeSummary(deal.id),
    listDefinitionsFor("deal"),
    listAttachmentsFor("deal", deal.id),
    listMeetingsFor({ dealId: deal.id }),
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
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">
              {deal.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <StageBadge stage={deal.stage} />
              <span className="font-mono text-2xl font-semibold tabular-nums">
                {formatCents(deal.valueCents, deal.currency)}
              </span>
            </div>
            <div className="mt-2">
              <EntityTags entity="deal" entityId={deal.id} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <EmailDrafter
              dealId={deal.id}
              contactId={deal.contactId ?? null}
              companyId={deal.companyId ?? null}
              configured={isAiConfigured()}
            />
            <InvoiceFromHoursButton
              dealId={deal.id}
              unbilledMinutes={timeSummary.unbilledMinutes}
            />
            <DealStageMenu id={deal.id} current={deal.stage} />
            <DealFormDialog
              mode="edit"
              deal={deal}
              companies={companies}
              contacts={contacts}
              members={members}
              customFieldDefinitions={customFieldDefinitions}
            >
              <Button variant="outline">
                <Pencil className="size-4" />
                Edit
              </Button>
            </DealFormDialog>
          </div>
        </div>
      </div>

      {(deal.stage === "won" || deal.stage === "lost") &&
        (deal.closeReason || deal.closeNote) && (
          <Card
            className={
              deal.stage === "won"
                ? "border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/10"
                : "border-rose-500/30 bg-rose-50/40 dark:bg-rose-950/10"
            }
          >
            <CardHeader>
              <CardTitle className="text-base">
                {deal.stage === "won" ? "Why we won" : "Why we lost"}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {deal.closeReason && (
                <p className="font-medium">{deal.closeReason}</p>
              )}
              {deal.closeNote && (
                <p className="text-muted-foreground whitespace-pre-wrap">
                  {deal.closeNote}
                </p>
              )}
            </CardContent>
          </Card>
        )}

      <Tabs defaultValue="overview">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="meetings">
            Meetings {meetings.length > 0 && `(${meetings.length})`}
          </TabsTrigger>
          <TabsTrigger value="files">
            Files {attachments.length > 0 && `(${attachments.length})`}
          </TabsTrigger>
          <TabsTrigger value="notes">
            Notes {notes.length > 0 && `(${notes.length})`}
          </TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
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

            {customFieldDefinitions.length > 0 && (
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Custom fields</CardTitle>
                </CardHeader>
                <CardContent>
                  <CustomFieldsDisplay
                    definitions={customFieldDefinitions}
                    values={
                      (deal.customFields as Record<string, unknown>) ?? {}
                    }
                  />
                </CardContent>
              </Card>
            )}

            <div className="md:col-span-2">
              <RecordSummaryPanel
                type="deal"
                id={deal.id}
                configured={isOpenAiConfigured()}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="meetings" className="mt-4">
          <MeetingsList meetings={meetings} />
        </TabsContent>

        <TabsContent value="files" className="mt-4">
          <AttachmentsCard
            entity="deal"
            entityId={deal.id}
            attachments={attachments}
            storageConfigured={isStorageConfigured()}
          />
        </TabsContent>

        <TabsContent value="notes" className="mt-4">
          <NotesSection relatedType="deal" relatedId={deal.id} notes={notes} />
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <ActivityTimeline activities={activities} />
        </TabsContent>
      </Tabs>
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
