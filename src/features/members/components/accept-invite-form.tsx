"use client";

import { Check } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { acceptInviteAction } from "@/features/members/actions";

export function AcceptInviteForm({
  token,
  signedInAs,
}: {
  token: string;
  signedInAs: string;
}) {
  const router = useRouter();

  const accept = useAction(acceptInviteAction, {
    onSuccess() {
      toast.success("You're in — welcome to the workspace");
      router.push("/dashboard");
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-3 text-center text-sm">
      <p className="text-muted-foreground">
        Signed in as{" "}
        <span className="text-foreground font-mono">{signedInAs}</span>
      </p>
      <Button
        className="w-full"
        disabled={accept.isExecuting}
        onClick={() => accept.execute({ token })}
      >
        <Check className="size-4" />
        {accept.isExecuting ? "Joining…" : "Accept invitation"}
      </Button>
    </div>
  );
}
