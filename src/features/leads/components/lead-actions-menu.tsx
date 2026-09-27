"use client";

import { Briefcase, MoreHorizontal, ThumbsDown, User } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  convertLeadToDealAction,
  updateLeadStatusAction,
} from "@/features/leads/actions";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  type LeadStatus,
} from "@/features/leads/schemas";

export function LeadActionsMenu({
  id,
  name,
  status,
}: {
  id: string;
  name: string;
  status: LeadStatus;
}) {
  const router = useRouter();
  const [convertOpen, setConvertOpen] = useState(false);
  const [title, setTitle] = useState("");

  const setStatus = useAction(updateLeadStatusAction, {
    onSuccess() {
      toast.success("Lead status updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const convert = useAction(convertLeadToDealAction, {
    onSuccess({ data }) {
      toast.success("Deal created");
      setConvertOpen(false);
      if (data?.dealId) router.push(`/deals/${data.dealId}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const busy = setStatus.isExecuting || convert.isExecuting;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={busy}
            >
              <MoreHorizontal className="size-4" />
              <span className="sr-only">Lead actions</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          {status !== "contacted" && (
            <DropdownMenuItem
              onClick={() => setStatus.execute({ id, status: "contacted" })}
            >
              Mark as contacted
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => {
              setTitle(`${name} — new deal`);
              setConvertOpen(true);
            }}
          >
            <Briefcase className="size-4" />
            Convert to deal
          </DropdownMenuItem>
          {status !== "unqualified" && (
            <DropdownMenuItem
              onClick={() =>
                setStatus.execute({ id, status: "unqualified" })
              }
            >
              <ThumbsDown className="size-4" />
              Reject
            </DropdownMenuItem>
          )}

          <DropdownMenuSeparator />
          {LEAD_STATUSES.map((s) => (
            <DropdownMenuItem
              key={s}
              disabled={s === status}
              onClick={() => setStatus.execute({ id, status: s })}
            >
              {LEAD_STATUS_LABELS[s]}
              {s === status && (
                <span className="text-muted-foreground ml-auto text-xs">
                  Current
                </span>
              )}
            </DropdownMenuItem>
          ))}

          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href={`/contacts/${id}`} />}>
            <User className="size-4" />
            Open contact
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convert lead to deal</DialogTitle>
            <DialogDescription>
              Creates a deal on the first stage of your default pipeline,
              linked to {name}. The lead is then marked as a customer.
            </DialogDescription>
          </DialogHeader>

          <Field>
            <FieldLabel htmlFor={`deal-title-${id}`}>Deal title</FieldLabel>
            <Input
              id={`deal-title-${id}`}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`${name} — new deal`}
            />
          </Field>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setConvertOpen(false)}
              disabled={convert.isExecuting}
            >
              Cancel
            </Button>
            <Button
              disabled={convert.isExecuting}
              onClick={() => convert.execute({ id, title })}
            >
              {convert.isExecuting ? "Creating…" : "Create deal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
