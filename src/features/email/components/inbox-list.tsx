"use client";

import { Mail, MailOpen } from "lucide-react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  markAllEmailsReadAction,
  markEmailReadAction,
} from "@/features/email/actions";
import { CreateTicketFromEmailButton } from "@/features/tickets/components/create-ticket-from-email-button";

type Row = {
  id: string;
  direction: "inbound" | "outbound";
  subject: string | null;
  fromEmail: string;
  fromName: string | null;
  sentAt: Date;
  readAt: Date | null;
  contactId: string | null;
  contactFirstName: string | null;
  contactLastName: string | null;
  companyId: string | null;
  companyName: string | null;
  textBody: string | null;
};

export function InboxList({ rows }: { rows: Row[] }) {
  const [, startTransition] = useTransition();

  const markRead = useAction(markEmailReadAction);
  const markAll = useAction(markAllEmailsReadAction);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {rows.length} {rows.length === 1 ? "message" : "messages"}
        </p>
        <Button
          size="sm"
          variant="outline"
          disabled={markAll.isExecuting}
          onClick={() => markAll.execute({})}
        >
          <MailOpen className="size-4" />
          Mark all read
        </Button>
      </div>

      <ul className="divide-border/60 divide-y rounded-lg border">
        {rows.map((r) => {
          const unread = r.direction === "inbound" && r.readAt === null;
          const personLabel =
            [r.contactFirstName, r.contactLastName].filter(Boolean).join(" ") ||
            r.fromName ||
            r.fromEmail;
          return (
            <li
              key={r.id}
              className={
                "flex items-start gap-3 px-4 py-3 " +
                (unread ? "bg-accent/30" : "")
              }
            >
              <div className="pt-0.5">
                {unread ? (
                  <Mail className="text-primary size-4" />
                ) : (
                  <MailOpen className="text-muted-foreground size-4" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={
                      "truncate text-sm " +
                      (unread ? "font-semibold" : "font-medium")
                    }
                  >
                    {personLabel}
                  </span>
                  {r.direction === "outbound" && (
                    <Badge variant="outline" className="text-[10px]">
                      sent
                    </Badge>
                  )}
                  <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                    {r.sentAt instanceof Date
                      ? r.sentAt.toISOString().slice(0, 10)
                      : ""}
                  </span>
                </div>
                <div className="text-sm">
                  {r.contactId ? (
                    <Link
                      href={`/contacts/${r.contactId}`}
                      onClick={() =>
                        unread &&
                        startTransition(() => markRead.execute({ id: r.id }))
                      }
                      className="hover:underline"
                    >
                      {r.subject ?? "(no subject)"}
                    </Link>
                  ) : (
                    <span>{r.subject ?? "(no subject)"}</span>
                  )}
                </div>
                {r.textBody && (
                  <p className="text-muted-foreground mt-1 line-clamp-1 text-xs">
                    {r.textBody.replace(/\s+/g, " ").slice(0, 240)}
                  </p>
                )}
                {r.companyName && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {r.companyName}
                  </p>
                )}
              </div>
              {r.direction === "inbound" && (
                <CreateTicketFromEmailButton emailId={r.id} />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
