"use client";

import { Check, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  publicAcceptQuoteAction,
  publicMarkQuoteViewedAction,
  publicRejectQuoteAction,
} from "@/features/quotes/actions";

export function PublicQuoteResponse({ token }: { token: string }) {
  const [note, setNote] = useState("");
  const [done, setDone] = useState<"accepted" | "rejected" | null>(null);

  const markViewed = useAction(publicMarkQuoteViewedAction);
  const accept = useAction(publicAcceptQuoteAction, {
    onSuccess() {
      setDone("accepted");
      toast.success("Quote accepted — thank you!");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const reject = useAction(publicRejectQuoteAction, {
    onSuccess() {
      setDone("rejected");
      toast("Quote declined");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  useEffect(() => {
    markViewed.execute({ token });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const isPending = accept.isExecuting || reject.isExecuting;

  if (done === "accepted") {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <Check className="text-emerald-600 dark:text-emerald-400 mx-auto size-10" />
          <p className="mt-3 font-semibold">Thank you — accepted!</p>
          <p className="text-muted-foreground mt-1 text-sm">
            We&apos;ll be in touch shortly with the next steps.
          </p>
        </CardContent>
      </Card>
    );
  }

  if (done === "rejected") {
    return (
      <Card>
        <CardContent className="py-8 text-center">
          <X className="text-rose-600 dark:text-rose-400 mx-auto size-10" />
          <p className="mt-3 font-semibold">Quote declined</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Thank you for letting us know.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Your response</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Field>
          <FieldLabel htmlFor="public-note">Add a note (optional)</FieldLabel>
          <Textarea
            id="public-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Anything you'd like us to know."
          />
          <FieldDescription>
            Visible to the issuer only.
          </FieldDescription>
        </Field>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => reject.execute({ token, note })}
          >
            <X className="size-4" />
            Decline
          </Button>
          <Button
            disabled={isPending}
            onClick={() => accept.execute({ token, note })}
          >
            <Check className="size-4" />
            Accept this quote
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
