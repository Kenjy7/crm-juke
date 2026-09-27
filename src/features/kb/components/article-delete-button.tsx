"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteArticleAction } from "@/features/kb/actions";

export function ArticleDeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);

  const del = useAction(deleteArticleAction, {
    onSuccess() {
      toast.success("Article deleted");
      router.push("/kb");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      setConfirming(false);
    },
  });

  // Two-step instead of a browser confirm() — a modal dialog would be
  // heavier than this decision deserves.
  return (
    <Button
      variant={confirming ? "destructive" : "outline"}
      disabled={del.isExecuting}
      onClick={() => {
        if (confirming) del.execute({ id });
        else setConfirming(true);
      }}
      onBlur={() => setConfirming(false)}
    >
      <Trash2 className="size-4" />
      {confirming ? "Click again to delete" : "Delete"}
    </Button>
  );
}
