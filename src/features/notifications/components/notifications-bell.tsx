"use client";

import { formatDistanceToNow } from "date-fns";
import { Bell, Check, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import type { Notification } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export function NotificationsBell({
  notifications,
  unreadCount,
}: {
  notifications: Notification[];
  unreadCount: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const markRead = useAction(markNotificationReadAction);
  const markAll = useAction(markAllNotificationsReadAction, {
    onSuccess() {
      toast.success("All notifications marked as read");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const del = useAction(deleteNotificationAction);

  const handleClick = (n: Notification) => {
    if (!n.readAt) markRead.execute({ id: n.id });
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="relative"
            aria-label="Notifications"
          >
            <Bell className="size-4" />
            {unreadCount > 0 && (
              <span className="bg-primary text-primary-foreground absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full text-[10px] font-semibold">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </Button>
        }
      />
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b p-3">
          <h3 className="text-sm font-semibold">Notifications</h3>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="xs"
              disabled={markAll.isExecuting}
              onClick={() => markAll.execute({})}
            >
              <Check className="size-3.5" />
              Mark all read
            </Button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="text-muted-foreground p-8 text-center text-sm">
              You&apos;re all caught up.
            </div>
          ) : (
            <ul className="divide-y">
              {notifications.map((n) => {
                const unread = !n.readAt;
                return (
                  <li
                    key={n.id}
                    className={cn(
                      "group hover:bg-muted/50 relative px-3 py-2.5 transition-colors",
                      unread && "bg-blue-50/50 dark:bg-blue-950/20",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleClick(n)}
                      className="block w-full pr-8 text-left"
                    >
                      <div className="flex items-start gap-2">
                        {unread && (
                          <span className="bg-primary mt-1.5 size-1.5 shrink-0 rounded-full" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={cn(
                              "text-sm",
                              unread && "font-medium",
                            )}
                          >
                            {n.title}
                          </p>
                          {n.body && (
                            <p className="text-muted-foreground mt-0.5 text-xs">
                              {n.body}
                            </p>
                          )}
                          <p className="text-muted-foreground mt-1 text-xs">
                            {formatDistanceToNow(new Date(n.createdAt), {
                              addSuffix: true,
                            })}
                          </p>
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => del.execute({ id: n.id })}
                      disabled={del.isExecuting}
                      className="text-muted-foreground hover:text-destructive absolute right-2 top-2 hidden p-1 group-hover:block"
                      aria-label="Delete notification"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="border-t p-2 text-center">
          <Button
            variant="ghost"
            size="sm"
            className="w-full"
            render={<Link href="/notifications" onClick={() => setOpen(false)} />}
          >
            See all
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
