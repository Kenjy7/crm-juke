"use client";

import { useState } from "react";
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import {
  DISMISS_REASON_LABELS,
  DISMISS_REASONS,
  type DismissReason,
} from "@/features/prospects/schemas";

const QUICK_REASONS = DISMISS_REASONS.filter((r) => r !== "other" && r !== "auto_filtered");

/**
 * Dismiss with one click on a reason. The reason is what the finder
 * learns from; "Other…" asks for a short note instead.
 */
export function DismissMenu({
  trigger,
  disabled,
  onDismiss,
}: {
  trigger: React.ReactElement;
  disabled?: boolean;
  onDismiss: (reason: DismissReason, note: string | null) => void;
}) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger disabled={disabled} render={trigger} />
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Why not a fit?</DropdownMenuLabel>
            {QUICK_REASONS.map((r) => (
              <DropdownMenuItem key={r} onClick={() => onDismiss(r, null)}>
                {DISMISS_REASON_LABELS[r]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setNote("");
              setNoteOpen(true);
            }}
          >
            Other…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={noteOpen} onOpenChange={setNoteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Why isn&apos;t this a fit?</DialogTitle>
            <DialogDescription>
              A short note helps you spot patterns later. Optional.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onDismiss("other", note.trim() || null);
              setNoteOpen(false);
            }}
          >
            <Textarea
              autoFocus
              aria-label="Reason"
              maxLength={500}
              placeholder="e.g. franchise, website is run by head office"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <DialogFooter className="mt-4">
              <Button type="button" variant="ghost" onClick={() => setNoteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Dismiss</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
