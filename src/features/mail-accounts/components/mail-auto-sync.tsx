"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { useEffect } from "react";
import { syncMyMailboxAction } from "@/features/mail-accounts/actions";

const CHECK_EVERY_MS = 5 * 60 * 1000;

// Keeps the connected mailbox fresh while the app is open. The server
// skips the run when the last sync is recent, so firing this is cheap.
export function MailAutoSync() {
  const router = useRouter();
  const { execute } = useAction(syncMyMailboxAction, {
    onSuccess({ data }) {
      if (data && data.stored > 0) router.refresh();
    },
  });

  useEffect(() => {
    execute({ onlyIfStale: true });
    const id = window.setInterval(
      () => execute({ onlyIfStale: true }),
      CHECK_EVERY_MS,
    );
    return () => window.clearInterval(id);
  }, [execute]);

  return null;
}
