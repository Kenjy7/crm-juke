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
import { softDeleteContactAction } from "@/features/contacts/actions";
import { ContactFormDialog } from "@/features/contacts/components/contact-form-dialog";
import type { Contact } from "@/lib/db/schema";

export function ContactRowActions({
  contact,
  companies,
}: {
  contact: Contact;
  companies: CompanyOption[];
}) {
  const [editOpen, setEditOpen] = useState(false);

  const del = useAction(softDeleteContactAction, {
    onSuccess() {
      toast.success("Contact moved to trash");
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
            onSelect={() => del.execute({ id: contact.id })}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ContactFormDialog
        mode="edit"
        contact={contact}
        companies={companies}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </>
  );
}
