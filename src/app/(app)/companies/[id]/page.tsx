import { ArrowLeft, ExternalLink, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { RecordSummaryPanel } from "@/features/ai/components/record-summary-panel";
import { CompanyFormDialog } from "@/features/companies/components/company-form-dialog";
import { PeppolStatus } from "@/features/companies/components/peppol-status";
import { getCompany } from "@/features/companies/queries";
import { NotesSection } from "@/features/notes/components/notes-section";
import { listNotesFor } from "@/features/notes/queries";
import { isAiConfigured } from "@/lib/ai/client";
import { COUNTRY_NAMES } from "@/lib/countries";

export default async function CompanyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const company = await getCompany(id);
  if (!company) notFound();

  const [notes, activities] = await Promise.all([
    listNotesFor("company", company.id),
    listActivitiesFor("company", company.id),
  ]);

  const addressLines = [
    company.addressLine1,
    company.addressLine2,
    [company.postalCode, company.city].filter(Boolean).join(" "),
    company.country ? COUNTRY_NAMES[company.country] ?? company.country : null,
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
          <div>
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
          </div>
          <CompanyFormDialog mode="edit" company={company}>
            <Button variant="outline">
              <Pencil className="size-4" />
              Edit
            </Button>
          </CompanyFormDialog>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <DetailRow label="VAT" value={company.vatNumber} />
            <DetailRow label="Industry" value={company.industry} />
            <DetailRow label="Website" value={company.website} />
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

        <div className="md:col-span-2">
          <RecordSummaryPanel
            type="company"
            id={company.id}
            configured={isAiConfigured()}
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

        <div className="md:col-span-2">
          <NotesSection
            relatedType="company"
            relatedId={company.id}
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
  value: string | null;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
