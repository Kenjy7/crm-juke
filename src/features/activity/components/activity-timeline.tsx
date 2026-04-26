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
import type { Activity } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export function ActivityTimeline({
  activities,
}: {
  activities: Activity[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Activity{" "}
          {activities.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({activities.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {activities.length === 0 ? (
          <p className="text-muted-foreground text-sm">No activity yet.</p>
        ) : (
          <ol className="relative space-y-3">
            <span
              aria-hidden
              className="bg-border absolute top-0 bottom-0 left-[11px] w-px"
            />
            {activities.map((a) => {
              const d = describeActivity(a);
              const Icon = d.icon;
              return (
                <li
                  key={a.id}
                  className="relative flex items-start gap-3 pl-0"
                >
                  <span
                    className={cn(
                      "ring-background relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full ring-4",
                      TONE_CLASSES[d.tone],
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1 pt-0.5 text-sm">
                    <div className="leading-snug">{d.text}</div>
                    <div className="text-muted-foreground mt-0.5 text-xs">
                      {relativeTime(a.createdAt)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
