"use client";

import { GripVertical, Settings2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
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

const DEFAULT_PREFS: Pref[] = DEFAULT_ORDER.map((id) => ({
  id,
  enabled: true,
}));

function parsePrefs(raw: string | null): Pref[] {
  if (!raw) return DEFAULT_PREFS;
  try {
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
    return DEFAULT_PREFS;
  }
}

// A tiny store over localStorage, read with useSyncExternalStore: the server
// and the first client render use the default order (no hydration mismatch),
// then React switches to the saved prefs. If localStorage is disabled, the
// prefs live in memory for the session.
const listeners = new Set<() => void>();
let memoryRaw: string | null = null;
let cachedRaw: string | null | undefined;
let cachedPrefs: Pref[] = DEFAULT_PREFS;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? memoryRaw;
  } catch {
    return memoryRaw;
  }
}

function getPrefsSnapshot(): Pref[] {
  const raw = readRaw();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedPrefs = parsePrefs(raw);
  }
  return cachedPrefs;
}

function getServerPrefsSnapshot(): Pref[] {
  return DEFAULT_PREFS;
}

function subscribePrefs(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function savePrefs(prefs: Pref[]) {
  memoryRaw = JSON.stringify(prefs);
  try {
    window.localStorage.setItem(STORAGE_KEY, memoryRaw);
  } catch {
    // localStorage might be disabled; memoryRaw keeps it for this session.
  }
  for (const listener of listeners) listener();
}

export function DashboardCustomizer({
  widgets,
}: {
  widgets: Partial<Record<DashboardWidgetId, React.ReactNode>>;
}) {
  const prefs = useSyncExternalStore(
    subscribePrefs,
    getPrefsSnapshot,
    getServerPrefsSnapshot,
  );
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Pref[]>(prefs);

  // Start every edit from the saved prefs.
  const onOpenChange = (next: boolean) => {
    if (next) setDraft(prefs);
    setOpen(next);
  };

  const apply = (next: Pref[]) => {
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
        <Dialog open={open} onOpenChange={onOpenChange}>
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
              onClick={() => setDraft(DEFAULT_PREFS)}
            >
              Reset
            </Button>
            <Button onClick={() => apply(draft)}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>

      <div className="flex flex-col gap-8">
        {prefs
          .filter((p) => p.enabled)
          .map((p) => (
            <div key={p.id}>{widgets[p.id] ?? null}</div>
          ))}
      </div>
    </div>
  );
}
