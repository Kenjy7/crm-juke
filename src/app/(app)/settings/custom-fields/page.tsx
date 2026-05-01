import { PageHeader } from "@/components/app/page-header";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DefinitionsTable } from "@/features/custom-fields/components/definitions-table";
import { NewDefinitionTrigger } from "@/features/custom-fields/components/definition-form-dialog";
import { listDefinitions } from "@/features/custom-fields/queries";
import {
  CUSTOM_FIELD_ENTITIES,
  type CustomFieldEntity,
} from "@/features/custom-fields/schemas";

const ENTITY_LABELS: Record<CustomFieldEntity, string> = {
  company: "Companies",
  contact: "Contacts",
  deal: "Deals",
};

export default async function CustomFieldsSettingsPage() {
  const all = await listDefinitions();
  const byEntity = CUSTOM_FIELD_ENTITIES.map((e) => ({
    entity: e,
    rows: all.filter((d) => d.entity === e),
  }));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Custom fields"
        description="Add structured fields to your records — anything you want to track that isn't a built-in property."
      />

      <div className="grid gap-4">
        {byEntity.map(({ entity, rows }) => (
          <Card key={entity}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                {ENTITY_LABELS[entity]}
              </CardTitle>
              <NewDefinitionTrigger defaultEntity={entity} />
            </CardHeader>
            <CardContent>
              <DefinitionsTable definitions={rows} />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
