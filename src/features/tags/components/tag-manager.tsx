"use client";

import { Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  createTagAction,
  deleteTagAction,
  updateTagAction,
} from "@/features/tags/actions";
import { TAG_COLORS, tagColorClasses, type TagColor } from "@/features/tags/colors";
import { TagBadge } from "@/features/tags/components/tag-badge";
import type { Tag } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

function ColorPicker({
  value,
  onChange,
}: {
  value: TagColor;
  onChange: (v: TagColor) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {TAG_COLORS.map((c) => {
        const cl = tagColorClasses(c);
        return (
          <button
            key={c}
            type="button"
            onClick={() => onChange(c)}
            aria-label={`Color ${c}`}
            className={cn(
              "size-5 rounded-full transition",
              cl.dot,
              value === c
                ? "ring-2 ring-offset-1 ring-offset-background"
                : "hover:opacity-80",
              value === c && cl.ring,
            )}
          />
        );
      })}
    </div>
  );
}

export function TagManager({ tags }: { tags: Tag[] }) {
  const [name, setName] = useState("");
  const [color, setColor] = useState<TagColor>("zinc");

  const create = useAction(createTagAction, {
    onSuccess() {
      setName("");
      toast.success("Tag created");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">New tag</CardTitle>
          <CardDescription>
            Tags help you group contacts, deals, and documents — and filter
            anywhere in the app.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              create.execute({ name, color });
            }}
          >
            <div className="flex-1 min-w-[12rem] space-y-1.5">
              <label className="text-sm font-medium">Name</label>
              <Input
                placeholder="VIP, champion, blocker…"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Color</label>
              <ColorPicker value={color} onChange={setColor} />
            </div>
            <div className="space-y-1.5">
              <span className="text-sm font-medium block">&nbsp;</span>
              <Button
                type="submit"
                disabled={create.isExecuting || !name.trim()}
              >
                <Plus className="size-4" />
                Add tag
              </Button>
            </div>
            {name.trim() && (
              <div className="space-y-1.5">
                <span className="text-sm font-medium block">Preview</span>
                <TagBadge name={name.trim()} color={color} />
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tags</CardTitle>
          <CardDescription>
            {tags.length === 0
              ? "No tags yet — create your first one above."
              : `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`}
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {tags.length > 0 && (
            <ul className="divide-y">
              {tags.map((tag) => (
                <TagRow key={tag.id} tag={tag} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function TagRow({ tag }: { tag: Tag }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(tag.name);
  const [color, setColor] = useState<TagColor>(
    (TAG_COLORS as readonly string[]).includes(tag.color)
      ? (tag.color as TagColor)
      : "zinc",
  );

  const update = useAction(updateTagAction, {
    onSuccess() {
      setEditing(false);
      toast.success("Tag updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const del = useAction(deleteTagAction, {
    onSuccess() {
      toast.success("Tag deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (editing) {
    return (
      <li className="bg-muted/30 px-4 py-3">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            update.execute({ id: tag.id, name, color });
          }}
        >
          <div className="flex-1 min-w-[12rem]">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <ColorPicker value={color} onChange={setColor} />
          <Button
            type="submit"
            size="sm"
            disabled={update.isExecuting || !name.trim()}
          >
            Save
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setEditing(false);
              setName(tag.name);
              setColor(
                (TAG_COLORS as readonly string[]).includes(tag.color)
                  ? (tag.color as TagColor)
                  : "zinc",
              );
            }}
          >
            Cancel
          </Button>
        </form>
      </li>
    );
  }

  return (
    <li className="hover:bg-muted/30 group flex items-center justify-between px-4 py-3 transition">
      <button
        type="button"
        className="text-left"
        onClick={() => setEditing(true)}
      >
        <TagBadge name={tag.name} color={tag.color} />
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-destructive size-8 opacity-0 group-hover:opacity-100"
        disabled={del.isExecuting}
        onClick={() => {
          if (
            confirm(
              `Delete "${tag.name}"? It will be removed from all records using it.`,
            )
          ) {
            del.execute({ id: tag.id });
          }
        }}
        aria-label="Delete tag"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}
