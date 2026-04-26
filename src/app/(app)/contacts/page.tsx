import { Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { ContactFormDialog } from "@/features/contacts/components/contact-form-dialog";
import { ContactsFilter } from "@/features/contacts/components/contacts-filter";
import { ContactsTable } from "@/features/contacts/components/contacts-table";
import { listContacts } from "@/features/contacts/queries";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string }>;
}) {
  const params = await searchParams;
  const companyId = params.company || null;

  const [allRows, rows, companies] = await Promise.all([
    listContacts(),
    companyId ? listContacts({ companyId }) : Promise.resolve(null),
    listCompaniesForSelect(),
  ]);

  const visibleRows = rows ?? allRows;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Contacts</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {visibleRows.length}{" "}
            {visibleRows.length === 1 ? "contact" : "contacts"}
            {companyId
              ? " at the selected company"
              : ` in your workspace`}
            .
          </p>
        </div>
        <ContactFormDialog mode="create" companies={companies}>
          <Button>
            <Plus className="size-4" />
            New contact
          </Button>
        </ContactFormDialog>
      </div>

      {companies.length > 0 && (
        <ContactsFilter
          companies={companies}
          selectedCompanyId={companyId}
        />
      )}

      {allRows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <Users className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-medium">No contacts yet</h2>
            <p className="text-muted-foreground text-sm">
              Add the people you work with at your client companies.
            </p>
          </div>
          <ContactFormDialog mode="create" companies={companies}>
            <Button variant="outline">
              <Plus className="size-4" />
              Add your first contact
            </Button>
          </ContactFormDialog>
        </div>
      ) : visibleRows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
          No contacts at this company.
        </p>
      ) : (
        <ContactsTable rows={visibleRows} companies={companies} />
      )}
    </div>
  );
}
