import { ExportCard } from "@/features/data-io/components/export-card";
import { ImportCard } from "@/features/data-io/components/import-card";

export default function DataSettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <ExportCard />
      <ImportCard />
    </div>
  );
}
