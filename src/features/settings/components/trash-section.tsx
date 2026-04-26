"use client";

import { ArchiveRestore, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  purgeFromTrashAction,
  restoreFromTrashAction,
} from "@/features/settings/actions";
import { formatDate } from "@/lib/format";

type Item = {
  id: string;
  label: string;
  deletedAt: Date;
};

type EntityType = "company" | "contact" | "deal";

const ENTITY_NOUN: Record<EntityType, { singular: string; plural: string }> = {
  company: { singular: "company", plural: "companies" },
  contact: { singular: "contact", plural: "contacts" },
  deal: { singular: "deal", plural: "deals" },
};

export function TrashSection({
  type,
  items,
}: {
  type: EntityType;
  items: Item[];
}) {
  const noun = ENTITY_NOUN[type];

  const restore = useAction(restoreFromTrashAction, {
    onSuccess() {
      toast.success(`${noun.singular} restored`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h2 className="font-heading text-lg font-semibold tracking-tight capitalize">
          {noun.plural}
        </h2>
        <span className="text-muted-foreground text-xs">
          {items.length} in trash
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-8 text-center text-sm">
          No {noun.plural} in trash.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {item.label}
                </div>
                <div className="text-muted-foreground text-xs">
                  Deleted {formatDate(item.deletedAt)}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={restore.isExecuting}
                  onClick={() => restore.execute({ type, id: item.id })}
                >
                  <ArchiveRestore className="size-4" />
                  Restore
                </Button>
                <PurgeDialog type={type} id={item.id} label={item.label} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PurgeDialog({
  type,
  id,
  label,
}: {
  type: EntityType;
  id: string;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const noun = ENTITY_NOUN[type];

  const purge = useAction(purgeFromTrashAction, {
    onSuccess() {
      toast.success(`${noun.singular} permanently deleted`);
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" size="sm" variant="ghost">
            <Trash2 className="size-4" />
            Delete forever
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Permanently delete?</DialogTitle>
          <DialogDescription>
            <strong>{label}</strong> will be permanently removed. This action
            cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={purge.isExecuting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={purge.isExecuting}
            onClick={() => purge.execute({ type, id })}
          >
            {purge.isExecuting ? "Deleting…" : "Delete forever"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
