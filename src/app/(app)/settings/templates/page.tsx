import { TemplateManager } from "@/features/line-item-templates/components/template-manager";
import { listLineItemTemplates } from "@/features/line-item-templates/queries";

export default async function TemplatesSettingsPage() {
  const templates = await listLineItemTemplates();
  return <TemplateManager templates={templates} />;
}
