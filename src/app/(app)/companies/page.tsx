import { Building2, Plus } from "lucide-react";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { CompaniesTable } from "@/features/companies/components/companies-table";
import { CompanyFormDialog } from "@/features/companies/components/company-form-dialog";
import { listCompanies } from "@/features/companies/queries";
import { listDefinitionsFor } from "@/features/custom-fields/queries";
import { TagFilter } from "@/features/tags/components/tag-filter";
import { getTagsForBulk, listTags } from "@/features/tags/queries";

function parseTagIds(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
}

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ tags?: string }>;
}) {
  const sp = await searchParams;
  const tagIds = parseTagIds(sp.tags);

  const [companies, allTags, customFieldDefinitions] = await Promise.all([
    listCompanies({ tagIds: tagIds.length > 0 ? tagIds : undefined }),
    listTags(),
    listDefinitionsFor("company"),
  ]);

  const tagsByCompany = await getTagsForBulk(
    "company",
    companies.map((c) => c.id),
  );

  const filtering = tagIds.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Companies"
        description={`${companies.length} ${
          companies.length === 1 ? "company" : "companies"
        }${filtering ? " matching filter" : " in your workspace"}.`}
        actions={
          <CompanyFormDialog
            mode="create"
            customFieldDefinitions={customFieldDefinitions}
          >
            <Button>
              <Plus className="size-4" />
              New company
            </Button>
          </CompanyFormDialog>
        }
      />

      {allTags.length > 0 && (
        <TagFilter tags={allTags} selectedIds={tagIds} />
      )}

      {companies.length === 0 && !filtering ? (
        <EmptyState
          icon={Building2}
          title="No companies yet"
          description="Add a company to begin tracking opportunities against it."
          action={
            <CompanyFormDialog
            mode="create"
            customFieldDefinitions={customFieldDefinitions}
          >
              <Button variant="outline">
                <Plus className="size-4" />
                Add your first company
              </Button>
            </CompanyFormDialog>
          }
        />
      ) : companies.length === 0 ? (
        <EmptyStateInline title="No companies match these tags." />
      ) : (
        <CompaniesTable
          companies={companies}
          tagsByCompany={tagsByCompany}
        />
      )}
    </div>
  );
}
