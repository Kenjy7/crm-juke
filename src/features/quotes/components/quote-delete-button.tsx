"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { softDeleteQuoteAction } from "@/features/quotes/actions";

export function QuoteDeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(softDeleteQuoteAction, {
    onSuccess() {
      toast.success("Quote moved to trash");
      router.push("/quotes");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-muted-foreground hover:text-destructive"
      disabled={isExecuting}
      onClick={() => {
        if (confirm("Move this quote to trash?")) execute({ id });
      }}
    >
      <Trash2 className="size-4" />
      Delete
    </Button>
  );
}
