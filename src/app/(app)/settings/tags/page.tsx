import { TagManager } from "@/features/tags/components/tag-manager";
import { listTags } from "@/features/tags/queries";

export default async function TagsSettingsPage() {
  const tags = await listTags();
  return <TagManager tags={tags} />;
}
