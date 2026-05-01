import { Bell } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { NotificationsList } from "@/features/notifications/components/notifications-list";
import {
  getUnreadNotificationCount,
  listNotifications,
} from "@/features/notifications/queries";

export default async function NotificationsPage() {
  const [rows, unread] = await Promise.all([
    listNotifications({ limit: 200 }),
    getUnreadNotificationCount(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Notifications"
        description={`${rows.length} total · ${unread} unread`}
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications yet"
          description="Updates about your tasks, quotes, and invoices will land here."
        />
      ) : (
        <NotificationsList notifications={rows} />
      )}
    </div>
  );
}
