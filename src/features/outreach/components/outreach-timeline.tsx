import { ArrowDownLeft, ArrowUpRight, Mail, MessageSquareText, Phone } from "lucide-react";
import type { TimelineMessage } from "@/features/outreach/messages";
import { MAILS_PER_SEQUENCE } from "@/features/outreach/schemas";
import { cn } from "@/lib/utils";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const CHANNEL_ICONS = { email: Mail, phone: Phone, linkedin: MessageSquareText } as const;

const STATUS_NOTES: Partial<Record<TimelineMessage["status"], string>> = {
  draft: "Draft",
  approved: "Approved, in the send queue",
  sending: "Sending",
  failed: "Not sent",
};

/**
 * Every contact moment with a lead, oldest first. Outgoing on the right,
 * incoming on the left, so a conversation reads like one.
 */
export function OutreachTimeline({ messages }: { messages: TimelineMessage[] }) {
  if (messages.length === 0) {
    return <p className="text-muted-foreground text-sm">No contact moments yet.</p>;
  }

  return (
    <ol className="flex flex-col gap-3">
      {messages.map((m) => {
        const out = m.direction === "out";
        const ChannelIcon = CHANNEL_ICONS[m.channel];
        const when = m.sentAt ?? m.createdAt;
        const note = STATUS_NOTES[m.status];
        return (
          <li key={m.id} className={cn("flex", out ? "justify-end" : "justify-start")}>
            <article
              className={cn(
                "flex w-full max-w-[85%] flex-col gap-1 rounded-lg border p-3 text-sm",
                out ? "bg-primary/5 border-primary/20" : "bg-card",
                m.status === "failed" && "border-destructive/40",
              )}
            >
              <header className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                {out ? (
                  <ArrowUpRight className="size-3.5 shrink-0" aria-label="Outgoing" />
                ) : (
                  <ArrowDownLeft className="size-3.5 shrink-0 text-emerald-600" aria-label="Incoming" />
                )}
                <ChannelIcon className="size-3.5 shrink-0" />
                <span className="text-foreground font-medium">
                  {out ? "You" : (m.fromEmail ?? "Them")}
                </span>
                {m.step !== null && (
                  <span>
                    · mail {m.step}/{MAILS_PER_SEQUENCE}
                  </span>
                )}
                {m.category && (
                  <span className={cn(m.category === "bounce" && "text-destructive")}>
                    · {m.category === "bounce" ? "bounced" : m.category.replace(/_/g, " ")}
                  </span>
                )}
                {note && (
                  <span className={cn(m.status === "failed" && "text-destructive")}>· {note}</span>
                )}
                <time className="ml-auto tabular-nums" dateTime={when.toISOString()}>
                  {dateFormatter.format(when)}
                </time>
              </header>
              {m.subject && <span className="font-medium break-words">{m.subject}</span>}
              {m.body && (
                <p className="text-muted-foreground line-clamp-[12] break-words whitespace-pre-wrap">{m.body}</p>
              )}
              {m.error && <p className="text-destructive text-xs">{m.error}</p>}
            </article>
          </li>
        );
      })}
    </ol>
  );
}
