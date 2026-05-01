"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CompanyOption } from "@/features/companies/components/company-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import type { DealSelectOption } from "@/features/deals/queries";
import type { MemberSelectOption } from "@/features/members/queries";
import { deleteTaskAction } from "@/features/tasks/actions";
import { TaskFormDialog } from "@/features/tasks/components/task-form-dialog";
import type { Task } from "@/lib/db/schema";

export function TaskRowActions({
  task,
  companies,
  contacts,
  deals,
  members,
}: {
  task: Task;
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  deals: DealSelectOption[];
  members: MemberSelectOption[];
}) {
  const [editOpen, setEditOpen] = useState(false);

  const del = useAction(deleteTaskAction, {
    onSuccess() {
      toast.success("Task deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" className="size-8">
              <MoreHorizontal className="size-4" />
              <span className="sr-only">Actions</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={del.isExecuting}
            onSelect={() => del.execute({ id: task.id })}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <TaskFormDialog
        mode="edit"
        task={task}
        companies={companies}
        contacts={contacts}
        deals={deals}
        members={members}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </>
  );
}
