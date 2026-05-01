"use client";

import { ChevronDown } from "lucide-react";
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
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { updateDealStageAction } from "@/features/deals/actions";
import {
  STAGE_LABELS,
} from "@/features/deals/components/stage-badge";
import {
  DEAL_STAGES,
  type DealStage,
  LOSS_REASONS,
  WIN_REASONS,
} from "@/features/deals/schemas";

export function DealStageMenu({
  id,
  current,
}: {
  id: string;
  current: DealStage;
}) {
  const [closeDialog, setCloseDialog] = useState<{
    stage: "won" | "lost";
  } | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const { execute, isExecuting } = useAction(updateDealStageAction, {
    onSuccess() {
      toast.success("Stage updated");
      setCloseDialog(null);
      setReason("");
      setNote("");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const handleSelect = (stage: DealStage) => {
    if (stage === current) return;
    if (stage === "won" || stage === "lost") {
      setCloseDialog({ stage });
      setReason("");
      setNote("");
    } else {
      execute({ id, stage });
    }
  };

  const reasons =
    closeDialog?.stage === "won" ? WIN_REASONS : LOSS_REASONS;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm" disabled={isExecuting}>
              Change stage
              <ChevronDown className="size-4" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {DEAL_STAGES.map((s) => (
            <DropdownMenuItem
              key={s}
              disabled={s === current}
              onSelect={() => handleSelect(s)}
            >
              {STAGE_LABELS[s]}
              {s === current && (
                <span className="text-muted-foreground ml-auto text-xs">
                  Current
                </span>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog
        open={closeDialog !== null}
        onOpenChange={(o) => {
          if (!o) setCloseDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Mark deal as {closeDialog?.stage === "won" ? "won" : "lost"}
            </DialogTitle>
            <DialogDescription>
              A short reason helps you spot patterns later — both wins and
              losses build your playbook.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="close-reason">
                {closeDialog?.stage === "won" ? "Why did we win?" : "Why did we lose?"}
              </FieldLabel>
              <Select
                value={reason}
                onValueChange={(v) => setReason(v ?? "")}
              >
                <SelectTrigger id="close-reason">
                  <SelectValue placeholder="Pick one" />
                </SelectTrigger>
                <SelectContent>
                  {reasons.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="close-note">Note (optional)</FieldLabel>
              <Textarea
                id="close-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anything to remember about this deal."
              />
            </Field>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCloseDialog(null)}
              disabled={isExecuting}
            >
              Cancel
            </Button>
            <Button
              disabled={isExecuting || !closeDialog}
              onClick={() => {
                if (!closeDialog) return;
                execute({
                  id,
                  stage: closeDialog.stage,
                  closeReason: reason || undefined,
                  closeNote: note || undefined,
                });
              }}
            >
              {isExecuting
                ? "Saving…"
                : closeDialog?.stage === "won"
                  ? "Mark won"
                  : "Mark lost"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
