"use client";

import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MemberCombobox } from "@/features/members/components/member-combobox";
import type { MemberSelectOption } from "@/features/members/queries";
import {
  assignTicketAction,
  setTicketPriorityAction,
  setTicketStatusAction,
} from "@/features/tickets/actions";
import {
  TICKET_PRIORITIES,
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  TICKET_STATUSES,
  type TicketPriority,
  type TicketStatus,
} from "@/features/tickets/schemas";

// The three fields an agent changes mid-conversation. They save on change
// instead of hiding behind the edit dialog — triaging a queue shouldn't
// cost a dialog round-trip per ticket.
export function TicketControls({
  id,
  status,
  priority,
  assigneeId,
  members,
}: {
  id: string;
  status: TicketStatus;
  priority: TicketPriority;
  assigneeId: string | null;
  members: MemberSelectOption[];
}) {
  const onError = ({ error }: { error: { serverError?: string } }) => {
    if (error.serverError) toast.error(error.serverError);
  };

  const setStatus = useAction(setTicketStatusAction, {
    onSuccess() {
      toast.success("Status updated");
    },
    onError,
  });

  const setPriority = useAction(setTicketPriorityAction, {
    onSuccess() {
      toast.success("Priority updated");
    },
    onError,
  });

  const assign = useAction(assignTicketAction, {
    onSuccess() {
      toast.success("Assignee updated");
    },
    onError,
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={status}
        onValueChange={(v) =>
          setStatus.execute({ id, status: v as TicketStatus })
        }
      >
        <SelectTrigger className="w-[11rem]" aria-label="Status">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TICKET_STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {TICKET_STATUS_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={priority}
        onValueChange={(v) =>
          setPriority.execute({ id, priority: v as TicketPriority })
        }
      >
        <SelectTrigger className="w-[8rem]" aria-label="Priority">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {TICKET_PRIORITIES.map((p) => (
            <SelectItem key={p} value={p}>
              {TICKET_PRIORITY_LABELS[p]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="w-[14rem]">
        <MemberCombobox
          members={members}
          value={assigneeId}
          onChange={(v) => assign.execute({ id, assigneeId: v ?? "" })}
        />
      </div>
    </div>
  );
}
