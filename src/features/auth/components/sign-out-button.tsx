"use client";

import { useAction } from "next-safe-action/hooks";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/features/auth/actions";

export function SignOutButton() {
  const { execute, isExecuting } = useAction(signOutAction);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={() => execute()}
      disabled={isExecuting}
    >
      <LogOut className="size-4" />
      Sign out
    </Button>
  );
}
