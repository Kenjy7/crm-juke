"use client";

import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteLeadFormAction } from "@/features/lead-forms/actions";
import { LeadFormDialog } from "./lead-form-dialog";
import type { LeadForm } from "@/lib/db/schema";

export function FormsList({
  forms,
  baseUrl,
}: {
  forms: LeadForm[];
  baseUrl: string;
}) {
  const remove = useAction(deleteLeadFormAction, {
    onSuccess() {
      toast.success("Form deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (forms.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">No forms yet.</p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium">Slug</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium text-right">Submissions</th>
            <th className="px-3 py-2 font-medium" aria-label="Row actions" />
          </tr>
        </thead>
        <tbody>
          {forms.map((f) => (
            <tr key={f.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <Link
                  href={`/settings/forms/${f.id}`}
                  className="font-medium hover:underline"
                >
                  {f.name}
                </Link>
                {f.description && (
                  <p className="text-muted-foreground truncate text-xs">
                    {f.description}
                  </p>
                )}
              </td>
              <td className="px-3 py-2">
                <code className="bg-muted/40 rounded px-1.5 py-0.5 text-xs">
                  {f.slug}
                </code>
              </td>
              <td className="px-3 py-2">
                <Badge variant={f.enabled ? "default" : "outline"}>
                  {f.enabled ? "Live" : "Paused"}
                </Badge>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {f.submissionCount}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    render={
                      <a
                        href={`${baseUrl}/f/${f.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Open hosted form"
                      >
                        <ExternalLink className="size-4" />
                      </a>
                    }
                  />
                  <LeadFormDialog mode="edit" form={f}>
                    <Button size="sm" variant="ghost">
                      <Pencil className="size-4" />
                    </Button>
                  </LeadFormDialog>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isExecuting}
                    onClick={() => {
                      if (
                        confirm(
                          `Delete form "${f.name}"? Past submissions will be removed too.`,
                        )
                      ) {
                        remove.execute({ id: f.id });
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
