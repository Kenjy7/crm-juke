"use client";

import { Play, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ContactCombobox } from "@/features/contacts/components/contact-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import {
  enrollContactsAction,
  enrollSegmentAction,
  runSequenceNowAction,
  stopEnrollmentAction,
} from "@/features/sequences/actions";
import type { EnrollmentRow } from "@/features/sequences/queries";
import { STOP_REASONS } from "@/features/sequences/schemas";
import { formatDateTime } from "@/lib/format";

const STATUS_VARIANT: Record<string, "default" | "secondary" | "outline"> = {
  active: "secondary",
  completed: "default",
  stopped: "outline",
  failed: "outline",
};

export function EnrollmentsPanel({
  sequenceId,
  hasSegment,
  rows,
  contacts,
}: {
  sequenceId: string;
  hasSegment: boolean;
  rows: EnrollmentRow[];
  contacts: ContactSelectOption[];
}) {
  const [contactId, setContactId] = useState<string | null>(null);

  const enroll = useAction(enrollContactsAction, {
    onSuccess({ data }) {
      toast.success(
        data?.enrolled ? `Enrolled ${data.enrolled}` : "Already enrolled",
      );
      setContactId(null);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const enrollSegment = useAction(enrollSegmentAction, {
    onSuccess({ data }) {
      toast.success(`Enrolled ${data?.enrolled ?? 0} contacts`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const runNow = useAction(runSequenceNowAction, {
    onSuccess({ data }) {
      toast.success(
        data
          ? `Sent ${data.sent}, enrolled ${data.enrolled}, stopped ${data.stopped}`
          : "Done",
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const stop = useAction(stopEnrollmentAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-medium">Contacts in this sequence</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-64">
            <ContactCombobox
              contacts={contacts}
              value={contactId}
              onChange={setContactId}
              placeholder="Add a contact…"
            />
          </div>
          <Button
            variant="outline"
            disabled={!contactId || enroll.isExecuting}
            onClick={() =>
              contactId &&
              enroll.execute({ sequenceId, contactIds: [contactId] })
            }
          >
            <UserPlus className="size-4" />
            Enrol
          </Button>
          {hasSegment && (
            <Button
              variant="outline"
              disabled={enrollSegment.isExecuting}
              onClick={() => enrollSegment.execute({ sequenceId })}
            >
              Enrol whole segment
            </Button>
          )}
          <Button
            variant="outline"
            disabled={runNow.isExecuting}
            onClick={() => runNow.execute({ id: sequenceId })}
          >
            <Play className="size-4" />
            Run due steps now
          </Button>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-sm">
          Nobody enrolled yet.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="px-3 py-2 font-medium">Contact</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 text-right font-medium">Step</th>
                <th className="px-3 py-2 font-medium">Next email</th>
                <th className="px-3 py-2 font-medium" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-border/60 border-t">
                  <td className="px-3 py-2">
                    <Link
                      href={`/contacts/${row.contactId}`}
                      className="font-medium hover:underline"
                    >
                      {[row.firstName, row.lastName].filter(Boolean).join(" ")}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {row.email}
                      {row.companyName ? ` · ${row.companyName}` : ""}
                    </p>
                    {row.error && (
                      <p className="text-destructive text-xs">{row.error}</p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant={STATUS_VARIANT[row.status] ?? "outline"}>
                      {row.status}
                    </Badge>
                    {row.stopReason && (
                      <p className="text-muted-foreground mt-1 text-xs">
                        {STOP_REASONS[row.stopReason] ?? row.stopReason}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.currentStep}
                  </td>
                  <td className="text-muted-foreground px-3 py-2 text-xs">
                    {row.nextRunAt ? formatDateTime(row.nextRunAt) : "—"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {row.status === "active" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Stop for this contact"
                        disabled={stop.isExecuting}
                        onClick={() => stop.execute({ id: row.id })}
                      >
                        <X className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
