import { ArrowDown, ArrowUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import type { EmailMessage } from "@/lib/db/schema";

export function EmailThread({ messages }: { messages: EmailMessage[] }) {
  if (messages.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No emails logged for this contact yet.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {messages.map((m) => {
        const inbound = m.direction === "inbound";
        return (
          <li key={m.id}>
            <Card className="overflow-hidden">
              <CardContent className="p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  {inbound ? (
                    <ArrowDown className="text-emerald-600 size-3" />
                  ) : (
                    <ArrowUp className="text-blue-600 size-3" />
                  )}
                  <span className="font-medium">
                    {inbound
                      ? `${m.fromName ?? m.fromEmail}`
                      : `to ${m.toEmails.join(", ")}`}
                  </span>
                  <span className="text-muted-foreground ml-auto tabular-nums">
                    {m.sentAt.toISOString().slice(0, 10)}
                  </span>
                </div>
                {m.subject && (
                  <p className="text-sm font-medium">{m.subject}</p>
                )}
                {m.textBody && (
                  <p className="text-muted-foreground whitespace-pre-wrap text-sm">
                    {m.textBody.slice(0, 1000)}
                  </p>
                )}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
