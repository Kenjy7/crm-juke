"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { Button } from "@/components/ui/button";
import {
  resubscribeAction,
  unsubscribeAction,
} from "@/features/marketing/unsubscribe-actions";

export function UnsubscribePanel({
  token,
  recipientId,
  email,
  alreadyOptedOut,
}: {
  token: string;
  recipientId: string | null;
  email: string | null;
  alreadyOptedOut: boolean;
}) {
  const [optedOut, setOptedOut] = useState(alreadyOptedOut);
  const [error, setError] = useState<string | null>(null);

  const unsubscribe = useAction(unsubscribeAction, {
    onSuccess() {
      setOptedOut(true);
      setError(null);
    },
    onError({ error: e }) {
      setError(e.serverError ?? "Something went wrong. Please try again.");
    },
  });

  const resubscribe = useAction(resubscribeAction, {
    onSuccess() {
      setOptedOut(false);
      setError(null);
    },
    onError({ error: e }) {
      setError(e.serverError ?? "Something went wrong. Please try again.");
    },
  });

  const busy = unsubscribe.isExecuting || resubscribe.isExecuting;

  if (optedOut) {
    return (
      <div className="space-y-4">
        <p className="text-sm">
          You&apos;ve been unsubscribed
          {email ? (
            <>
              {" "}
              — <span className="font-medium">{email}</span> won&apos;t receive
              any more marketing email from us.
            </>
          ) : (
            "."
          )}
        </p>
        <p className="text-muted-foreground text-sm">
          We may still email you about ongoing work, quotes or invoices.
        </p>
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => resubscribe.execute({ token })}
        >
          That was a mistake — resubscribe me
        </Button>
        {error && <p className="text-destructive text-sm">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Unsubscribe
        {email ? (
          <>
            {" "}
            <span className="font-medium">{email}</span>
          </>
        ) : null}{" "}
        from marketing email?
      </p>
      <Button
        disabled={busy}
        onClick={() => unsubscribe.execute({ token, recipientId })}
      >
        {unsubscribe.isExecuting ? "Unsubscribing…" : "Unsubscribe me"}
      </Button>
      {error && <p className="text-destructive text-sm">{error}</p>}
    </div>
  );
}
