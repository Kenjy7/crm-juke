import { PageHeader } from "@/components/app/page-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CompanyDedupClusters,
  ContactDedupClusters,
} from "@/features/dedup/components/dedup-clusters";
import {
  findDuplicateCompanyClusters,
  findDuplicateContactClusters,
} from "@/features/dedup/queries";

export const dynamic = "force-dynamic";

export default async function DedupSettingsPage() {
  const [contactClusters, companyClusters] = await Promise.all([
    findDuplicateContactClusters(),
    findDuplicateCompanyClusters(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Find duplicates"
        description="Spot duplicate contacts (matched by email) and companies (matched by VAT, then by normalised name). Pick a primary and merge — duplicates get soft-deleted and can be restored from Trash."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Contacts ({contactClusters.length} clusters)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ContactDedupClusters clusters={contactClusters} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Companies ({companyClusters.length} clusters)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <CompanyDedupClusters clusters={companyClusters} />
        </CardContent>
      </Card>
    </div>
  );
}
