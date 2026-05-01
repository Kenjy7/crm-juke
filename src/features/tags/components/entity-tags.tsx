import { TagPicker } from "@/features/tags/components/tag-picker";
import { listTags } from "@/features/tags/queries";
import { getTagsFor } from "@/features/tags/queries";
import type { TagEntity } from "@/features/tags/schemas";

// Server component — does its own data fetching so detail pages don't have
// to wire it up themselves.
export async function EntityTags({
  entity,
  entityId,
}: {
  entity: TagEntity;
  entityId: string;
}) {
  const [allTags, selected] = await Promise.all([
    listTags(),
    getTagsFor(entity, entityId),
  ]);

  return (
    <TagPicker
      entity={entity}
      entityId={entityId}
      allTags={allTags}
      selected={selected}
    />
  );
}
