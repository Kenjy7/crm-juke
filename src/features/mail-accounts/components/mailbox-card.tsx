"use client";

import { AlertCircle, Mail, RefreshCw, Unplug } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  disconnectMailboxAction,
  setAutoCreateLeadsAction,
  syncMyMailboxAction,
} from "@/features/mail-accounts/actions";
import type { MyMailAccount } from "@/features/mail-accounts/queries";

const CONNECT_URL = "/api/integrations/microsoft/connect";

const ERROR_LABELS: Record<string, string> = {
  not_configured:
    "Outlook is not configured on the server yet (MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, MAIL_TOKEN_KEY).",
  invalid_state: "The sign-in expired or was tampered with. Please try again.",
};

export function MailboxCard({
  account,
  configured,
  justConnected,
  error,
}: {
  account: MyMailAccount;
  configured: boolean;
  justConnected: boolean;
  error: string | null;
}) {
  const router = useRouter();

  // The OAuth callback reports back through the query string — show it
  // once, then clean the URL.
  useEffect(() => {
    if (justConnected) {
      toast.success("Outlook connected — first sync is running");
      router.replace("/settings/email");
    } else if (error) {
      toast.error(ERROR_LABELS[error] ?? error);
      router.replace("/settings/email");
    }
  }, [justConnected, error, router]);

  const sync = useAction(syncMyMailboxAction, {
    onSuccess({ data }) {
      toast.success(
        data?.stored
          ? `Synced ${data.stored} ${data.stored === 1 ? "email" : "emails"}`
          : "Up to date",
      );
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const disconnect = useAction(disconnectMailboxAction, {
    onSuccess() {
      toast.success("Mailbox disconnected");
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const autoLeads = useAction(setAutoCreateLeadsAction, {
    onSuccess({ data }) {
      toast.success(
        data?.enabled
          ? "New senders will now become leads"
          : "Automatic leads from email turned off",
      );
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const needsReconnect = account?.lastError?.startsWith("Reconnect needed");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Outlook mailbox</CardTitle>
        <CardDescription>
          Connect your Microsoft 365 mailbox. Mail with your contacts shows up
          on their timeline and in the Inbox, and mail you send from the CRM
          goes out from your own address and lands in your Sent Items.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!account ? (
          <Button disabled={!configured} render={<a href={CONNECT_URL} />}>
            <Mail className="size-4" />
            Connect Outlook
          </Button>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{account.email}</p>
                <p className="text-muted-foreground text-xs">
                  {account.lastSyncedAt
                    ? `Last synced ${new Date(account.lastSyncedAt).toLocaleString()}`
                    : "First sync pending…"}
                </p>
              </div>
              <div className="flex gap-2">
                {needsReconnect ? (
                  <Button size="sm" render={<a href={CONNECT_URL} />}>
                    <Mail className="size-4" />
                    Reconnect
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={sync.isExecuting}
                    onClick={() => sync.execute({ onlyIfStale: false })}
                  >
                    <RefreshCw
                      className={
                        "size-4 " + (sync.isExecuting ? "animate-spin" : "")
                      }
                    />
                    Sync now
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disconnect.isExecuting}
                  onClick={() => disconnect.execute({})}
                >
                  <Unplug className="size-4" />
                  Disconnect
                </Button>
              </div>
            </div>
            <label className="flex items-start gap-3 rounded-md border p-3">
              <Checkbox
                className="mt-0.5"
                checked={!!account.autoCreateLeadsSince}
                disabled={autoLeads.isExecuting}
                onCheckedChange={(checked) =>
                  autoLeads.execute({ enabled: checked === true })
                }
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">
                  Turn new senders into leads
                </span>
                <span className="text-muted-foreground block text-xs">
                  Mail sent directly to you by someone who isn&apos;t in the
                  CRM yet creates a lead with a follow-up task. No-reply
                  addresses, newsletters (Outlook&apos;s &ldquo;Other&rdquo;
                  tab), your own domain and platforms like LinkedIn or Google
                  are skipped. Only mail received after you switch this on.
                </span>
              </span>
            </label>
            {account.lastError && (
              <p className="text-destructive flex items-start gap-2 text-sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                {account.lastError}
              </p>
            )}
          </>
        )}
        {!configured && !account && (
          <p className="text-muted-foreground text-sm">
            {ERROR_LABELS.not_configured}
          </p>
        )}
        <p className="text-muted-foreground text-xs">
          Only mail with people who exist as a contact (or, with the option
          above, new leads) is copied into the CRM. The first sync looks back
          30 days.
        </p>
      </CardContent>
    </Card>
  );
}
