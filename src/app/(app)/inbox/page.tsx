import { Inbox } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { InboxList } from "@/features/email/components/inbox-list";
import { listInboxMessages } from "@/features/email/queries";

export default async function InboxPage() {
  const rows = await listInboxMessages();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Inbox"
        description="Mail with your contacts, synced from Outlook."
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No emails yet"
          description="Connect your Outlook mailbox in Settings → Email. Mail with your contacts will show up here."
        />
      ) : (
        <InboxList rows={rows} />
      )}
    </div>
  );
}
