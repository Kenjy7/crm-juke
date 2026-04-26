import { Building2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CompaniesTable } from "@/features/companies/components/companies-table";
import { CompanyFormDialog } from "@/features/companies/components/company-form-dialog";
import { listCompanies } from "@/features/companies/queries";

export default async function CompaniesPage() {
  const companies = await listCompanies();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Companies</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {companies.length}{" "}
            {companies.length === 1 ? "company" : "companies"} in your
            workspace.
          </p>
        </div>
        <CompanyFormDialog mode="create">
          <Button>
            <Plus className="size-4" />
            New company
          </Button>
        </CompanyFormDialog>
      </div>

      {companies.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <Building2 className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-medium">No companies yet</h2>
            <p className="text-muted-foreground text-sm">
              Add a company to begin tracking opportunities against it.
            </p>
          </div>
          <CompanyFormDialog mode="create">
            <Button variant="outline">
              <Plus className="size-4" />
              Add your first company
            </Button>
          </CompanyFormDialog>
        </div>
      ) : (
        <CompaniesTable companies={companies} />
      )}
    </div>
  );
}
