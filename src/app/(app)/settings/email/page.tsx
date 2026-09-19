import { MailboxCard } from "@/features/mail-accounts/components/mailbox-card";
import { isMicrosoftConfigured } from "@/features/mail-accounts/microsoft";
import { getMyMailAccount } from "@/features/mail-accounts/queries";

export default async function EmailSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const [account, params] = await Promise.all([
    getMyMailAccount(),
    searchParams,
  ]);
  return (
    <MailboxCard
      account={account}
      configured={isMicrosoftConfigured()}
      justConnected={params.connected === "1"}
      error={params.error ?? null}
    />
  );
}
