import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { inboundTagFor } from "@/features/email/inbound-tag";
import { MailboxCard } from "@/features/mail-accounts/components/mailbox-card";
import { isMicrosoftConfigured } from "@/features/mail-accounts/microsoft";
import { getMyMailAccount } from "@/features/mail-accounts/queries";
import { requireWorkspace } from "@/lib/auth";

export default async function EmailSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const [account, params, { workspaceId, role }] = await Promise.all([
    getMyMailAccount(),
    searchParams,
    requireWorkspace(),
  ]);
  // The routing tag lets mail into this workspace — admins only.
  const inboundTag =
    role === "owner" || role === "admin" ? inboundTagFor(workspaceId) : null;

  return (
    <div className="space-y-6">
      <MailboxCard
        account={account}
        configured={isMicrosoftConfigured()}
        justConnected={params.connected === "1"}
        error={params.error ?? null}
      />
      {inboundTag && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Inbound email address</CardTitle>
            <CardDescription>
              Add this tag to the local part of your inbound-parse address so
              forwarded mail lands in this workspace, e.g.{" "}
              <span className="font-mono">inbox+{"{tag}"}@your-inbound-domain</span>.
              Keep it private: anyone who knows it can send mail into this
              workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <code className="bg-muted block rounded-md px-3 py-2 text-sm break-all">
              {inboundTag}
            </code>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
