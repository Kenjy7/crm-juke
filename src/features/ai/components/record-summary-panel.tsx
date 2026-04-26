"use client";

import { Sparkles } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type RecordSummary,
  summarizeRecordAction,
} from "@/features/ai/actions";

type RecordType = "deal" | "company" | "contact";

const HINT_COPY: Record<RecordType, string> = {
  deal: "Generate a concise overview of this deal's status and concrete next steps based on its notes and activity log.",
  company:
    "Generate a concise overview of this customer's relationship — open deals, active contacts, and recommended next steps.",
  contact:
    "Generate a concise overview of this contact's recent activity and recommended follow-ups.",
};

export function RecordSummaryPanel({
  type,
  id,
  configured,
}: {
  type: RecordType;
  id: string;
  configured: boolean;
}) {
  const [result, setResult] = useState<RecordSummary | null>(null);

  const { execute, isExecuting } = useAction(summarizeRecordAction, {
    onSuccess({ data }) {
      if (data) setResult(data);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4" />
          AI summary
        </CardTitle>
        <Button
          variant="outline"
          size="sm"
          disabled={isExecuting || !configured}
          onClick={() => execute({ type, id })}
        >
          {isExecuting ? "Thinking…" : result ? "Regenerate" : "Generate"}
        </Button>
      </CardHeader>
      <CardContent className="text-sm">
        {!configured ? (
          <p className="text-muted-foreground">
            AI is not configured. Add{" "}
            <code className="bg-muted rounded px-1 py-0.5 text-xs">
              ANTHROPIC_API_KEY
            </code>{" "}
            to your{" "}
            <code className="bg-muted rounded px-1 py-0.5 text-xs">
              .env.local
            </code>{" "}
            and restart the dev server.
          </p>
        ) : result ? (
          <div className="space-y-4">
            <p className="text-foreground leading-relaxed whitespace-pre-wrap">
              {result.summary}
            </p>
            {result.nextSteps.length > 0 && (
              <div>
                <p className="text-muted-foreground mb-2 text-xs font-medium uppercase tracking-wide">
                  Suggested next steps
                </p>
                <ul className="space-y-1.5">
                  {result.nextSteps.map((step, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-muted-foreground tabular-nums">
                        {i + 1}.
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground">{HINT_COPY[type]}</p>
        )}
      </CardContent>
    </Card>
  );
}
