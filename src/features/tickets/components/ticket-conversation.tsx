import { Lock, Mail, MessageSquare } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TicketReplyComposer } from "@/features/tickets/components/ticket-reply-composer";
import type { MemberSelectOption } from "@/features/members/queries";
import type { TicketMessage } from "@/lib/db/schema";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

function authorLabel(
  m: TicketMessage,
  memberLabels: Record<string, string>,
  customerName: string | null,
) {
  if (m.authorId) return memberLabels[m.authorId] ?? "Team";
  if (m.authorContactId || m.emailMessageId) return customerName ?? "Customer";
  return "System";
}

export function TicketConversation({
  ticketId,
  messages,
  members,
  customerName,
}: {
  ticketId: string;
  messages: TicketMessage[];
  members: MemberSelectOption[];
  customerName: string | null;
}) {
  const memberLabels = Object.fromEntries(members.map((m) => [m.id, m.label]));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Conversation{" "}
          {messages.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({messages.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <TicketReplyComposer ticketId={ticketId} />

        {messages.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nothing logged yet — the first reply or note shows up here.
          </p>
        ) : (
          <ul className="space-y-3">
            {messages.map((m) => {
              const isNote = m.kind === "note";
              const fromCustomer = !m.authorId;
              const Icon = isNote ? Lock : fromCustomer ? Mail : MessageSquare;

              return (
                <li
                  key={m.id}
                  className={cn(
                    "rounded-lg border p-3",
                    isNote &&
                      "border-amber-200 bg-amber-50/60 dark:border-amber-900/50 dark:bg-amber-950/20",
                  )}
                >
                  <div className="flex items-center gap-2 text-xs">
                    <Icon
                      className={cn(
                        "size-3.5",
                        isNote
                          ? "text-amber-600 dark:text-amber-400"
                          : "text-muted-foreground",
                      )}
                    />
                    <span className="font-medium">
                      {authorLabel(m, memberLabels, customerName)}
                    </span>
                    {isNote && (
                      <span className="text-amber-700 dark:text-amber-400">
                        internal note
                      </span>
                    )}
                    <span className="text-muted-foreground ml-auto tabular-nums">
                      {formatDate(m.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm whitespace-pre-wrap">{m.body}</p>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
