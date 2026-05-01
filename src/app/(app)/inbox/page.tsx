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
        description="Two-way email tied to your contacts."
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No emails yet"
          description="Forward your inbound email to /api/webhooks/email/inbound to start logging conversations on contacts."
        />
      ) : (
        <InboxList rows={rows} />
      )}
    </div>
  );
}
