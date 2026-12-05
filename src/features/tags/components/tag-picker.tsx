"use client";

import { Check, Plus, Tag as TagIcon } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { createTagAction, setEntityTagsAction } from "@/features/tags/actions";
import { tagColorClasses, TAG_COLORS } from "@/features/tags/colors";
import { TagBadge, TagList } from "@/features/tags/components/tag-badge";
import type { TagEntity } from "@/features/tags/schemas";
import type { Tag } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

type TagOption = Pick<Tag, "id" | "name" | "color">;

export function TagPicker({
  entity,
  entityId,
  allTags,
  selected,
}: {
  entity: TagEntity;
  entityId: string;
  allTags: TagOption[];
  selected: TagOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [tagIds, setTagIds] = useState<string[]>(selected.map((t) => t.id));

  // Reset local state when the prop changes (e.g. after revalidation).
  // Done during render rather than in an effect, as the React docs advise.
  const [prevSelected, setPrevSelected] = useState(selected);
  if (selected !== prevSelected) {
    setPrevSelected(selected);
    setTagIds(selected.map((t) => t.id));
  }

  const setTags = useAction(setEntityTagsAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const create = useAction(createTagAction, {
    onSuccess({ data, input }) {
      if (data?.id) {
        const next = [...tagIds, data.id];
        setTagIds(next);
        setTags.execute({ entity, entityId, tagIds: next });
        toast.success(`Tag "${input.name}" created`);
        router.refresh();
      }
      setSearch("");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const matching = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allTags;
    return allTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [search, allTags]);

  const exactMatch = useMemo(
    () =>
      allTags.find((t) => t.name.toLowerCase() === search.trim().toLowerCase()),
    [search, allTags],
  );

  const toggle = (id: string) => {
    const next = tagIds.includes(id)
      ? tagIds.filter((x) => x !== id)
      : [...tagIds, id];
    setTagIds(next);
    setTags.execute({ entity, entityId, tagIds: next });
  };

  // Pick a deterministic-but-varied color for new tags based on name.
  const colorFor = (name: string) => {
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
    return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              "group hover:bg-muted/50 flex min-h-7 flex-wrap items-center gap-1.5 rounded-md px-1 py-1 text-left transition",
              "focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2",
            )}
          >
            {selected.length === 0 ? (
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs px-1">
                <TagIcon className="size-3.5" />
                Add tags
              </span>
            ) : (
              <TagList items={selected} />
            )}
          </button>
        }
      />
      <PopoverContent align="start" className="w-72 p-0">
        <Command>
          <CommandInput
            placeholder="Search or create a tag…"
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty className="p-3 text-center text-sm">
              {search.trim() ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  disabled={create.isExecuting}
                  onClick={() =>
                    create.execute({
                      name: search.trim(),
                      color: colorFor(search.trim()),
                    })
                  }
                >
                  <Plus className="size-4" />
                  Create &ldquo;{search.trim()}&rdquo;
                </Button>
              ) : (
                <span className="text-muted-foreground">No tags yet.</span>
              )}
            </CommandEmpty>
            <CommandGroup>
              {matching.map((t) => {
                const checked = tagIds.includes(t.id);
                const c = tagColorClasses(t.color);
                return (
                  <CommandItem
                    key={t.id}
                    value={`${t.name} ${t.id}`}
                    onSelect={() => toggle(t.id)}
                  >
                    <Check
                      className={cn(
                        "size-4",
                        checked ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <span className={cn("size-1.5 rounded-full", c.dot)} />
                    {t.name}
                  </CommandItem>
                );
              })}
              {search.trim() && !exactMatch && (
                <CommandItem
                  value={`__create_${search}`}
                  disabled={create.isExecuting}
                  onSelect={() =>
                    create.execute({
                      name: search.trim(),
                      color: colorFor(search.trim()),
                    })
                  }
                >
                  <Plus className="size-4" />
                  Create &ldquo;{search.trim()}&rdquo;
                  <TagBadge
                    name={search.trim()}
                    color={colorFor(search.trim())}
                    size="xs"
                  />
                </CommandItem>
              )}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
