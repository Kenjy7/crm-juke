"use client";

import { formatDistanceToNow } from "date-fns";
import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/features/notifications/actions";
import type { Notification } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export function NotificationsList({
  notifications,
}: {
  notifications: Notification[];
}) {
  const markRead = useAction(markNotificationReadAction);
  const markAll = useAction(markAllNotificationsReadAction);
  const del = useAction(deleteNotificationAction);

  const hasUnread = notifications.some((n) => !n.readAt);

  return (
    <div className="space-y-4">
      {hasUnread && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="sm"
            disabled={markAll.isExecuting}
            onClick={() => markAll.execute({})}
          >
            Mark all as read
          </Button>
        </div>
      )}

      <ul className="divide-y rounded-lg border">
        {notifications.map((n) => {
          const unread = !n.readAt;
          const Wrapper = n.link ? Link : "div";
          const wrapperProps = n.link
            ? { href: n.link, onClick: () => markRead.execute({ id: n.id }) }
            : {};

          return (
            <li
              key={n.id}
              className={cn(
                "group hover:bg-muted/50 relative flex items-start gap-3 px-4 py-3",
                unread && "bg-blue-50/40 dark:bg-blue-950/20",
              )}
            >
              {unread && (
                <span
                  className="bg-primary mt-2 size-1.5 shrink-0 rounded-full"
                  aria-label="Unread"
                />
              )}
              {/* @ts-expect-error — polymorphic link/div */}
              <Wrapper {...wrapperProps} className="min-w-0 flex-1">
                <p className={cn("text-sm", unread && "font-medium")}>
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
              </Wrapper>
              <button
                type="button"
                onClick={() => del.execute({ id: n.id })}
                disabled={del.isExecuting}
                className="text-muted-foreground hover:text-destructive p-1 opacity-0 transition-opacity group-hover:opacity-100"
                aria-label="Delete notification"
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
