import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { OutreachTaskList } from "@/features/outreach/components/task-list";
import { listOutreachTasks } from "@/features/outreach/queries";
import { brusselsDateString } from "@/features/outreach/task-rules";

export default async function OutreachTasksPage() {
  const tasks = await listOutreachTasks();
  const today = brusselsDateString(new Date());

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/leads/outreach" />}>
          <ArrowLeft className="size-4" />
          Outreach
        </Button>
      </div>
      <PageHeader
        eyebrow="Outreach"
        title="Tasks"
        description="Contact moments outside mail, due date first. Two workdays after the second mail of a sequence a call task appears (LinkedIn when there's no number). Ticking one off logs it in the lead's timeline, and “interested” or “not interested” closes the mail sequence."
      />
      <Card>
        <CardContent className="py-4">
          <OutreachTaskList
            tasks={tasks.map((t) => ({ ...t, name: t.name ?? null }))}
            today={today}
          />
        </CardContent>
      </Card>
    </div>
  );
}
