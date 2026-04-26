import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  describeActivity,
  relativeTime,
  TONE_CLASSES,
} from "@/features/activity/utils";
import type { ActivityListItem } from "@/features/dashboard/queries";
import { cn } from "@/lib/utils";

export function RecentActivity({ rows }: { rows: ActivityListItem[] }) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-base">Recent activity</CardTitle>
      </CardHeader>
      <CardContent className="flex-1">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">No activity yet.</p>
        ) : (
          <ul className="divide-y">
            {rows.map((a) => {
              const d = describeActivity(a);
              const Icon = d.icon;
              const Wrapper = d.href ? Link : "div";
              return (
                <li
                  key={a.id}
                  className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full",
                      TONE_CLASSES[d.tone],
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <Wrapper
                    href={d.href ?? "#"}
                    className={cn(
                      "min-w-0 flex-1 text-sm",
                      d.href && "hover:text-foreground",
                      !d.href && "text-muted-foreground",
                    )}
                  >
                    <div className="truncate leading-snug">{d.text}</div>
                    <div className="text-muted-foreground mt-0.5 text-xs">
                      {relativeTime(a.createdAt)}
                    </div>
                  </Wrapper>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
