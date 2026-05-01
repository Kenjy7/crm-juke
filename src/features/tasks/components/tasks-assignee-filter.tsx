"use client";

import { Check, ChevronsUpDown, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import type { MemberSelectOption } from "@/features/members/queries";
import type { TaskStatusFilter } from "@/features/tasks/queries";
import { cn } from "@/lib/utils";

export function TasksAssigneeFilter({
  members,
  currentUserId,
  value,
  status,
}: {
  members: MemberSelectOption[];
  currentUserId: string;
  value: string | "me" | null;
  status: TaskStatusFilter;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const statusParam = status === "open" ? "" : `status=${status}`;
  const buildHref = (assignee: string | null) => {
    const parts = [statusParam, assignee ? `assignee=${assignee}` : ""].filter(
      Boolean,
    );
    return parts.length === 0 ? "/tasks" : `/tasks?${parts.join("&")}`;
  };

  const label =
    value === "me"
      ? "Assigned to me"
      : value
        ? (members.find((m) => m.id === value)?.label ?? "Filtered")
        : "All assignees";

  const go = (assignee: string | null) => {
    setOpen(false);
    router.push(buildHref(assignee));
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button variant="outline" size="sm" className="font-normal">
            <Users className="size-3.5" />
            {label}
            <ChevronsUpDown className="size-3.5 opacity-50" />
          </Button>
        }
      />
      <PopoverContent align="end" className="w-64 p-0">
        <Command>
          <CommandInput placeholder="Filter by member…" />
          <CommandList>
            <CommandEmpty>No members found.</CommandEmpty>
            <CommandGroup>
              <CommandItem value="all" onSelect={() => go(null)}>
                <Check
                  className={cn(
                    "size-4",
                    value === null ? "opacity-100" : "opacity-0",
                  )}
                />
                All assignees
              </CommandItem>
              <CommandItem value="me" onSelect={() => go("me")}>
                <Check
                  className={cn(
                    "size-4",
                    value === "me" || value === currentUserId
                      ? "opacity-100"
                      : "opacity-0",
                  )}
                />
                Assigned to me
              </CommandItem>
              {members.map((m) => (
                <CommandItem
                  key={m.id}
                  value={`${m.label} ${m.id}`}
                  onSelect={() => go(m.id)}
                >
                  <Check
                    className={cn(
                      "size-4",
                      value === m.id ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {m.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
