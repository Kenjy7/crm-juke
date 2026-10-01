import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { RecordSummaryPanel } from "@/features/ai/components/record-summary-panel";
import { CompanyEnrichButton } from "@/features/companies/components/enrich-button";
import { CompanyFormDialog } from "@/features/companies/components/company-form-dialog";
import { PeppolStatus } from "@/features/companies/components/peppol-status";
import { CompanyPortalButton } from "@/features/companies/components/portal-button";
import { getCompany } from "@/features/companies/queries";
import { env } from "@/env";
import { CustomFieldsDisplay } from "@/features/custom-fields/components/custom-fields-section";
import { listDefinitionsFor } from "@/features/custom-fields/queries";
import { AttachmentsCard } from "@/features/attachments/components/attachments-card";
import { listAttachmentsFor } from "@/features/attachments/queries";
import { isStorageConfigured } from "@/lib/supabase/admin";
import { MeetingsList } from "@/features/meetings/components/meetings-list";
import { listMeetingsFor } from "@/features/meetings/queries";
import { EntityTags } from "@/features/tags/components/entity-tags";
import { isApolloConfigured } from "@/lib/apollo";
import { HistoryCard } from "@/features/history/components/history-card";
import { listHistoryFor } from "@/features/history/queries";
import { LinkedDocumentsCard } from "@/features/documents/components/linked-documents-card";
import { isOpenAiConfigured } from "@/lib/ai/openai";
import { COUNTRY_NAMES } from "@/lib/countries";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const company = await getCompany(id);
  if (!company) notFound();

  const [history, activities, customFieldDefinitions, attachments, meetings] =
    await Promise.all([
      listHistoryFor({ companyId: company.id }),
      listActivitiesFor("company", company.id),
      listDefinitionsFor("company"),
      listAttachmentsFor("company", company.id),
      listMeetingsFor({ companyId: company.id }),
    ]);

  const addressLines = [
    company.addressLine1,
    company.addressLine2,
    [company.postalCode, company.city].filter(Boolean).join(" "),
    company.country
      ? (COUNTRY_NAMES[company.country] ?? company.country)
      : null,
  ].filter(Boolean);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/companies" />}
        >
          <ArrowLeft className="size-4" />
          All companies
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-semibold tracking-tight">
              {company.name}
            </h1>
            <div className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
              {company.industry && (
                <Badge variant="secondary" className="font-normal">
                  {company.industry}
                </Badge>
              )}
              {company.website && (
                <a
                  href={
                    company.website.startsWith("http")
                      ? company.website
                      : `https://${company.website}`
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-foreground inline-flex items-center gap-1"
                >
                  {company.website.replace(/^https?:\/\//, "")}
                  <ExternalLink className="size-3" />
                </a>
              )}
            </div>
            <div className="mt-2">
              <EntityTags entity="company" entityId={company.id} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CompanyPortalButton
              companyId={company.id}
              initialToken={company.portalToken}
              baseUrl={env.NEXT_PUBLIC_APP_URL}
            />
            <CompanyEnrichButton
              companyId={company.id}
              apolloConfigured={isApolloConfigured()}
            />
            <CompanyFormDialog
              mode="edit"
              company={company}
              customFieldDefinitions={customFieldDefinitions}
            >
              <Button variant="outline">
                <Pencil className="size-4" />
                Edit
              </Button>
            </CompanyFormDialog>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="history">
            History {history.length > 0 && `(${history.length})`}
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
                <CardTitle className="text-base">Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <DetailRow label="VAT" value={company.vatNumber} />
                <DetailRow label="Industry" value={company.industry} />
                <DetailRow label="Website" value={company.website} />
                <DetailRow
                  label="Email"
                  value={company.email}
                  href={company.email ? `mailto:${company.email}` : null}
                />
                <DetailRow
                  label="Phone"
                  value={company.phone}
                  href={company.phone ? `tel:${company.phone}` : null}
                />
                <DetailRow label="LinkedIn" value={company.linkedinUrl} />
              </CardContent>
            </Card>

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

            <div className="md:col-span-2">
              <PeppolStatus company={company} />
            </div>

            {customFieldDefinitions.length > 0 && (
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Custom fields</CardTitle>
                </CardHeader>
                <CardContent>
                  <CustomFieldsDisplay
                    definitions={customFieldDefinitions}
                    values={
                      (company.customFields as Record<string, unknown>) ?? {}
                    }
                  />
                </CardContent>
              </Card>
            )}

            <div className="md:col-span-2">
              <RecordSummaryPanel
                type="company"
                id={company.id}
                configured={isOpenAiConfigured()}
              />
            </div>

            {company.notes && (
              <Card className="md:col-span-2">
                <CardHeader>
                  <CardTitle className="text-base">Description</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-muted-foreground whitespace-pre-wrap text-sm">
                    {company.notes}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          <HistoryCard
            relatedType="company"
            relatedId={company.id}
            items={history}
          />
        </TabsContent>

        <TabsContent value="meetings" className="mt-4">
          <MeetingsList meetings={meetings} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4">
          <div className="space-y-4">
            <LinkedDocumentsCard items={history} />
            <AttachmentsCard
              entity="company"
              entityId={company.id}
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

function DetailRow({
  label,
  value,
  href,
}: {
  label: string;
  value: string | null;
  href?: string | null;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      {value && href ? (
        <a href={href} className="truncate text-right hover:underline">
          {value}
        </a>
      ) : (
        <span className="truncate text-right">{value || "—"}</span>
      )}
    </div>
  );
}
