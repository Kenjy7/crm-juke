import { Plus, Users } from "lucide-react";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { ContactFormDialog } from "@/features/contacts/components/contact-form-dialog";
import { ContactsFilter } from "@/features/contacts/components/contacts-filter";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { listContacts } from "@/features/contacts/queries";
import { listDefinitionsFor } from "@/features/custom-fields/queries";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const params = await searchParams;
  const companyId = params.company || null;

  const [allRows, rows, companies, customFieldDefinitions] = await Promise.all([
    listContacts(),
    companyId ? listContacts({ companyId }) : Promise.resolve(null),
    listCompaniesForSelect(),
    listDefinitionsFor("contact"),
  ]);

  const visibleRows = rows ?? allRows;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Contacts"
        description={`${visibleRows.length} ${
          visibleRows.length === 1 ? "contact" : "contacts"
        }${companyId ? " at the selected company" : " in your workspace"}.`}
        actions={
          <ContactFormDialog
            mode="create"
            companies={companies}
            customFieldDefinitions={customFieldDefinitions}
          >
            <Button>
              <Plus className="size-4" />
              New contact
            </Button>
          </ContactFormDialog>
        }
      />

      {companies.length > 0 && (
        <ContactsFilter
          companies={companies}
          selectedCompanyId={companyId}
        />
      )}

      {allRows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No contacts yet"
          description="Add the people you work with at your client companies."
          action={
            <ContactFormDialog
            mode="create"
            companies={companies}
            customFieldDefinitions={customFieldDefinitions}
          >
              <Button variant="outline">
                <Plus className="size-4" />
                Add your first contact
              </Button>
            </ContactFormDialog>
          }
        />
      ) : visibleRows.length === 0 ? (
        <EmptyStateInline title="No contacts at this company." />
      ) : (
        <ContactsTable rows={visibleRows} companies={companies} />
      )}
    </div>
  );
}
