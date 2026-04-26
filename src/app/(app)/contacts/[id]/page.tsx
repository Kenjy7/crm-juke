import { ArrowLeft, Mail, Pencil, Phone } from "lucide-react";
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
import { ContactFormDialog } from "@/features/contacts/components/contact-form-dialog";
import { getContact } from "@/features/contacts/queries";
import { NotesSection } from "@/features/notes/components/notes-section";
import { listNotesFor } from "@/features/notes/queries";
import { isAiConfigured } from "@/lib/ai/client";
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
  const [notes, activities] = await Promise.all([
    listNotesFor("contact", contact.id),
    listActivitiesFor("contact", contact.id),
  ]);
  const fullName = [contact.firstName, contact.lastName]
    .filter(Boolean)
    .join(" ");

  const addressLines = [
    contact.addressLine1,
    contact.addressLine2,
    [contact.postalCode, contact.city].filter(Boolean).join(" "),
    contact.country
      ? COUNTRY_NAMES[contact.country] ?? contact.country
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
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {fullName}
            </h1>
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              {contact.role && <span>{contact.role}</span>}
              {company && (
                <>
                  {contact.role && <span>·</span>}
                  <Link
                    href={`/companies/${company.id}`}
                    className="hover:text-foreground hover:underline"
                  >
                    {company.name}
                  </Link>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <EmailDrafter
              contactId={contact.id}
              companyId={contact.companyId ?? null}
              recipientEmail={contact.email}
              configured={isAiConfigured()}
            />
            <ContactFormDialog
              mode="edit"
              contact={contact}
              companies={companies}
            >
              <Button variant="outline">
                <Pencil className="size-4" />
                Edit
              </Button>
            </ContactFormDialog>
          </div>
        </div>
      </div>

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
                <a href={`tel:${contact.phone}`} className="hover:underline">
                  {contact.phone}
                </a>
              ) : (
                <span className="text-muted-foreground">No phone</span>
              )}
            </div>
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
          <RecordSummaryPanel
            type="contact"
            id={contact.id}
            configured={isAiConfigured()}
          />
        </div>

        <div className="md:col-span-2">
          <NotesSection
            relatedType="contact"
            relatedId={contact.id}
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
