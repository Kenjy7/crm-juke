import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app/app-sidebar";
import { MailAutoSync } from "@/features/mail-accounts/components/mail-auto-sync";
import { CommandPalette } from "@/features/command-palette/command-palette";
import { loadCommandIndex } from "@/features/command-palette/queries";
import { SearchTrigger } from "@/features/command-palette/search-trigger";
import { NotificationsBell } from "@/features/notifications/components/notifications-bell";
import {
  getUnreadNotificationCount,
  listNotifications,
} from "@/features/notifications/queries";
import { requireWorkspace } from "@/lib/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { workspaceName, user } = await requireWorkspace();
  const [commandIndex, recentNotifications, unreadCount] = await Promise.all([
    loadCommandIndex(),
    listNotifications({ limit: 10 }),
    getUnreadNotificationCount(),
  ]);

  return (
    <SidebarProvider>
      <MailAutoSync />
      <AppSidebar
        workspaceName={workspaceName}
        userEmail={user.email ?? ""}
      />
      <SidebarInset>
        <CommandPalette index={commandIndex}>
          <header className="border-border/60 flex h-14 shrink-0 items-center gap-2 border-b px-4">
            <SidebarTrigger className="-ml-1" />
            <div className="flex-1" />
            <SearchTrigger />
            <NotificationsBell
              notifications={recentNotifications}
              unreadCount={unreadCount}
            />
          </header>
          <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6 lg:p-10">
            {children}
          </div>
        </CommandPalette>
      </SidebarInset>
    </SidebarProvider>
  );
}
