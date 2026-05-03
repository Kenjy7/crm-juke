"use client";

import { GripVertical, Settings2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export type DashboardWidgetId =
  | "stats"
  | "briefing"
  | "tasks"
  | "activity";

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  stats: "Stats cards",
  briefing: "AI daily briefing",
  tasks: "Upcoming tasks",
  activity: "Recent activity",
};

const DEFAULT_ORDER: DashboardWidgetId[] = [
  "stats",
  "briefing",
  "tasks",
  "activity",
];

const STORAGE_KEY = "crm-juke:dashboard-widgets";

type Pref = { id: DashboardWidgetId; enabled: boolean };

function loadPrefs(): Pref[] {
  if (typeof window === "undefined") return DEFAULT_ORDER.map((id) => ({ id, enabled: true }));
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_ORDER.map((id) => ({ id, enabled: true }));
    const parsed = JSON.parse(raw) as { id: string; enabled: boolean }[];
    const known = new Map<DashboardWidgetId, boolean>();
    for (const item of parsed) {
      if (DEFAULT_ORDER.includes(item.id as DashboardWidgetId)) {
        known.set(item.id as DashboardWidgetId, item.enabled);
      }
    }
    const order: DashboardWidgetId[] = [
      ...parsed
        .map((p) => p.id as DashboardWidgetId)
        .filter((id) => DEFAULT_ORDER.includes(id)),
      ...DEFAULT_ORDER.filter(
        (id) => !parsed.some((p) => p.id === id),
      ),
    ];
    return order.map((id) => ({
      id,
      enabled: known.get(id) ?? true,
    }));
  } catch {
    return DEFAULT_ORDER.map((id) => ({ id, enabled: true }));
  }
}

function savePrefs(prefs: Pref[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // localStorage might be disabled — silent fallback to in-memory state.
  }
}

export function DashboardCustomizer({
  widgets,
}: {
  widgets: Partial<Record<DashboardWidgetId, React.ReactNode>>;
}) {
  // Render the default order on the server to avoid hydration mismatch;
  // only swap in user prefs after mount.
  const [prefs, setPrefs] = useState<Pref[]>(() =>
    DEFAULT_ORDER.map((id) => ({ id, enabled: true })),
  );
  const [hydrated, setHydrated] = useState(false);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Pref[]>(prefs);

  useEffect(() => {
    const loaded = loadPrefs();
    setPrefs(loaded);
    setDraft(loaded);
    setHydrated(true);
  }, []);

  const apply = (next: Pref[]) => {
    setPrefs(next);
    setDraft(next);
    savePrefs(next);
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.length) return;
    const next = [...draft];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft(next);
  };

  const toggle = (id: DashboardWidgetId) => {
    setDraft((prev) =>
      prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p)),
    );
  };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button variant="outline" size="sm">
                <Settings2 className="size-4" />
                Customize
              </Button>
            }
          />
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Dashboard widgets</DialogTitle>
            <DialogDescription>
              Toggle and reorder the cards on your dashboard. Saved per
              browser.
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-border/60 divide-y">
            {draft.map((pref, i) => (
              <li
                key={pref.id}
                className="flex items-center gap-3 py-2 text-sm"
              >
                <GripVertical className="text-muted-foreground size-4" />
                <Checkbox
                  checked={pref.enabled}
                  onCheckedChange={() => toggle(pref.id)}
                  aria-label={`Toggle ${WIDGET_LABELS[pref.id]}`}
                />
                <span className="flex-1">{WIDGET_LABELS[pref.id]}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label="Move up"
                >
                  ↑
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => move(i, 1)}
                  disabled={i === draft.length - 1}
                  aria-label="Move down"
                >
                  ↓
                </Button>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                const reset = DEFAULT_ORDER.map((id) => ({
                  id,
                  enabled: true,
                }));
                setDraft(reset);
              }}
            >
              Reset
            </Button>
            <Button onClick={() => apply(draft)}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>

      <div className="flex flex-col gap-8" suppressHydrationWarning>
        {(hydrated ? prefs : DEFAULT_ORDER.map((id) => ({ id, enabled: true })))
          .filter((p) => p.enabled)
          .map((p) => (
            <div key={p.id}>{widgets[p.id] ?? null}</div>
          ))}
      </div>
    </div>
  );
}
