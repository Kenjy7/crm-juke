"use client";

import {
  Bookmark,
  BookmarkPlus,
  ChevronDown,
  Trash2,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createSavedViewAction,
  deleteSavedViewAction,
} from "@/features/saved-views/actions";
import type { SavedViewRow } from "@/features/saved-views/queries";
import type { SavedViewEntity } from "@/features/saved-views/schemas";

export function SavedViewsMenu({
  entity,
  basePath,
  views,
}: {
  entity: SavedViewEntity;
  basePath: string;
  views: SavedViewRow[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");

  const currentQuery = searchParams.toString();
  const hasFilters = currentQuery.length > 0;

  // Match a view if its query string matches the current URL.
  const activeView = views.find((v) => v.queryString === currentQuery);

  const create = useAction(createSavedViewAction, {
    onSuccess() {
      toast.success("View saved");
      setSaveOpen(false);
      setName("");
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteSavedViewAction, {
    onSuccess() {
      toast.success("View deleted");
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const goTo = (queryString: string) => {
    router.push(queryString ? `${basePath}?${queryString}` : basePath);
  };

  return (
    <div className="flex items-center gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm">
              <Bookmark className="size-4" />
              {activeView ? activeView.name : "Views"}
              <ChevronDown className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="start">
          <DropdownMenuLabel>Saved views</DropdownMenuLabel>
          {views.length === 0 ? (
            <DropdownMenuItem disabled>
              No saved views yet
            </DropdownMenuItem>
          ) : (
            views.map((view) => (
              <DropdownMenuItem
                key={view.id}
                onSelect={() => goTo(view.queryString)}
                className="flex items-center justify-between gap-2"
              >
                <span className="truncate">{view.name}</span>
                <button
                  type="button"
                  className="text-muted-foreground hover:text-destructive opacity-60 hover:opacity-100"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Delete "${view.name}"?`)) {
                      remove.execute({ id: view.id });
                    }
                  }}
                  aria-label={`Delete ${view.name}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </DropdownMenuItem>
            ))
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={!hasFilters || !!activeView}
            onSelect={() => setSaveOpen(true)}
          >
            <BookmarkPlus className="size-4" />
            Save current view…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Save view</DialogTitle>
            <DialogDescription>
              Bookmark the current filters under a name for quick access later.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="view-name">Name</FieldLabel>
            <Input
              id="view-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Belgian customers, hot pipeline, …"
              maxLength={60}
            />
            <p className="text-muted-foreground mt-1 text-xs">
              Filters: <code className="font-mono">{pathname}?{currentQuery || "—"}</code>
            </p>
          </Field>
          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setSaveOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={!name.trim() || create.isExecuting}
              onClick={() =>
                create.execute({
                  entity,
                  name,
                  queryString: currentQuery,
                })
              }
            >
              {create.isExecuting ? "Saving…" : "Save view"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
