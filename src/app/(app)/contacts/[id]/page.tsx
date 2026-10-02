import { ArrowLeft, ExternalLink, Mail, Pencil, Phone, Send } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { EmailDrafter } from "@/features/ai/components/email-drafter";
import { EmailComposer } from "@/features/email/components/email-composer";
import { EmailThread } from "@/features/email/components/email-thread";
import { listEmailsForContact } from "@/features/email/queries";
import { canCurrentUserSendEmail } from "@/features/mail-accounts/queries";
import { RecordSummaryPanel } from "@/features/ai/components/record-summary-panel";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { ContactFormDialog } from "@/features/contacts/components/contact-form-dialog";
import { ContactEnrichButton } from "@/features/contacts/components/enrich-button";
import { getContact } from "@/features/contacts/queries";
import { CustomFieldsDisplay } from "@/features/custom-fields/components/custom-fields-section";
import { LeadStatusBadge } from "@/features/leads/components/lead-status-badge";
import type { LeadStatus } from "@/features/leads/schemas";
import { listDefinitionsFor } from "@/features/custom-fields/queries";
import { AttachmentsCard } from "@/features/attachments/components/attachments-card";
import { listAttachmentsFor } from "@/features/attachments/queries";
import { isStorageConfigured } from "@/lib/supabase/admin";
import { MeetingsList } from "@/features/meetings/components/meetings-list";
import { listMeetingsFor } from "@/features/meetings/queries";
import { ContactMarketingCard } from "@/features/marketing/components/contact-marketing-card";
import { listContactCampaignActivity } from "@/features/campaigns/queries";
import { listEnrollmentsForContact } from "@/features/sequences/queries";
import { OutreachTimeline } from "@/features/outreach/components/outreach-timeline";
import { findProspectForContact, listLeadMessages } from "@/features/outreach/queries";
import { EntityTags } from "@/features/tags/components/entity-tags";
import { isApolloConfigured } from "@/lib/apollo";
import { HistoryCard } from "@/features/history/components/history-card";
import { listHistoryFor } from "@/features/history/queries";
import { LinkedDocumentsCard } from "@/features/documents/components/linked-documents-card";
import { isAiConfigured } from "@/lib/ai/client";
import { isOpenAiConfigured } from "@/lib/ai/openai";
import { COUNTRY_NAMES } from "@/lib/countries";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [row, companies] = await Promise.all([
    getContact(id),
    listCompaniesForSelect(),
  ]);
  if (!row) notFound();

  const { contact, company } = row;
  const [
    history,
    activities,
    emails,
    customFieldDefinitions,
    attachments,
    meetings,
    campaignActivity,
    enrollments,
    prospectId,
    outreachMessages,
  ] = await Promise.all([
    listHistoryFor({ contactId: contact.id }),
    listActivitiesFor("contact", contact.id),
    listEmailsForContact(contact.id),
    listDefinitionsFor("contact"),
    listAttachmentsFor("contact", contact.id),
    listMeetingsFor({ contactId: contact.id }),
    listContactCampaignActivity(contact.id),
    listEnrollmentsForContact(contact.id),
    findProspectForContact(contact.id),
    listLeadMessages(contact.id),
  ]);
  // Leads get the outreach history tab even before the first contact moment.
  const showOutreach = outreachMessages.length > 0 || contact.leadStatus !== null;
  const fullName = [contact.firstName, contact.lastName]
    .filter(Boolean)
    .join(" ");
  // `role` is what people type; `title` is what enrichment found.
  const jobTitle = contact.role ?? contact.title;

  const addressLines = [
    contact.addressLine1,
    contact.addressLine2,
    [contact.postalCode, contact.city].filter(Boolean).join(" "),
    contact.country
      ? (COUNTRY_NAMES[contact.country] ?? contact.country)
      : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/contacts" />}
        >
          <ArrowLeft className="size-4" />
          All contacts
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tight">
                {fullName}
              </h1>
              {contact.leadStatus && (
                <LeadStatusBadge status={contact.leadStatus as LeadStatus} />
              )}
            </div>
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {jobTitle && <span>{jobTitle}</span>}
              {company && (
                <>
                  {jobTitle && <span>·</span>}
                  <Link
                    href={`/companies/${company.id}`}
                    className="hover:text-foreground hover:underline"
                  >
                    {company.name}
                  </Link>
                </>
              )}
            </div>
            <div className="mt-2">
              <EntityTags entity="contact" entityId={contact.id} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            {prospectId && (
              <Button
                variant="outline"
                size="sm"
                render={<Link href={`/leads/outreach/${prospectId}`} />}
              >
                <Send className="size-4" />
                Outreach
              </Button>
            )}
            <EmailComposer
              contactId={contact.id}
              companyId={contact.companyId ?? undefined}
              defaultTo={contact.email ?? undefined}
              emailConfigured={await canCurrentUserSendEmail()}
            />
            <EmailDrafter
              contactId={contact.id}
              companyId={contact.companyId ?? null}
              recipientEmail={contact.email}
              configured={isAiConfigured()}
            />
            <ContactEnrichButton
              contactId={contact.id}
              apolloConfigured={isApolloConfigured()}
            />
            <ContactFormDialog
              mode="edit"
              contact={contact}
              companies={companies}
              customFieldDefinitions={customFieldDefinitions}
            >
              <Button variant="outline">
                <Pencil className="size-4" />
                Edit
              </Button>
            </ContactFormDialog>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="history">
            History {history.length > 0 && `(${history.length})`}
          </TabsTrigger>
          {showOutreach && (
            <TabsTrigger value="outreach">
              Outreach{" "}
              {outreachMessages.length > 0 && `(${outreachMessages.length})`}
            </TabsTrigger>
          )}
          <TabsTrigger value="emails">
            Emails {emails.length > 0 && `(${emails.length})`}
          </TabsTrigger>
          <TabsTrigger value="meetings">
            Meetings {meetings.length > 0 && `(${meetings.length})`}
          </TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Contact</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-center gap-3">
                  <Mail className="text-muted-foreground size-4" />
                  {contact.email ? (
                    <a
                      href={`mailto:${contact.email}`}
                      className="hover:underline"
                    >
                      {contact.email}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">No email</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <Phone className="text-muted-foreground size-4" />
                  {contact.phone ? (
                    <a
                      href={`tel:${contact.phone}`}
                      className="hover:underline"
                    >
                      {contact.phone}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">No phone</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <ExternalLink className="text-muted-foreground size-4" />
                  {contact.linkedinUrl ? (
                    <a
                      href={contact.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate hover:underline"
                    >
                      {contact.linkedinUrl.replace(/^https?:\/\/(www\.)?/, "")}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">No LinkedIn</span>
                  )}
                </div>
              </CardContent>
            </Card>

            <ContactMarketingCard
              contactId={contact.id}
              optedOutAt={contact.marketingOptOutAt}
              campaigns={campaignActivity}
              enrollments={enrollments}
            />

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Address</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {addressLines.length > 0 ? (
                  <address className="text-muted-foreground not-italic">
                    {addressLines.map((line, i) => (
                      <div key={i}>{line}</div>
                    ))}
                  </address>
                ) : (
                  <p className="text-muted-foreground">No address on file.</p>
                )}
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
                      (contact.customFields as Record<string, unknown>) ?? {}
                    }
                  />
                </CardContent>
              </Card>
            )}

            <div className="md:col-span-2">
              <RecordSummaryPanel
                type="contact"
                id={contact.id}
                configured={isOpenAiConfigured()}
              />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <HistoryCard
            relatedType="contact"
            relatedId={contact.id}
            items={history}
          />
        </TabsContent>

        {showOutreach && (
          <TabsContent value="outreach" className="mt-4">
            <Card>
              <CardContent className="p-4">
                <OutreachTimeline messages={outreachMessages} />
              </CardContent>
            </Card>
          </TabsContent>
        )}

        <TabsContent value="emails" className="mt-4">
          <Card>
            <CardContent className="p-4">
              <EmailThread messages={emails} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="meetings" className="mt-4">
          <MeetingsList meetings={meetings} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <div className="space-y-4">
            <LinkedDocumentsCard items={history} />
            <AttachmentsCard
              entity="contact"
              entityId={contact.id}
              attachments={attachments}
              storageConfigured={isStorageConfigured()}
            />
          </div>
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <ActivityTimeline activities={activities} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
