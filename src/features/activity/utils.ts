import {
  CheckCircle2,
  FilePen,
  FilePlus,
  FileText,
  type LucideIcon,
  RotateCcw,
  Trash2,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { NOTE_KIND_META } from "@/features/notes/kind-meta";
import type { NoteKind } from "@/features/notes/schemas";
import type { Activity } from "@/lib/db/schema";

const TYPE_LABEL: Record<string, string> = {
  contact: "contact",
  company: "company",
  deal: "deal",
  task: "task",
  note: "note",
  quote: "quote",
  ticket: "ticket",
};

const PATH_FOR: Record<string, string> = {
  contact: "/contacts",
  company: "/companies",
  deal: "/deals",
  quote: "/quotes",
  ticket: "/tickets",
};

export type ActivityDescription = {
  text: string;
  href?: string;
  icon: LucideIcon;
  tone: "neutral" | "positive" | "warn" | "danger";
};

export function describeActivity(a: Activity): ActivityDescription {
  const meta = (a.metadata ?? {}) as Record<string, string | undefined>;
  const name = meta.name ?? meta.title ?? meta.number ?? "";
  const typeLabel = TYPE_LABEL[a.objectType] ?? a.objectType;
  const path = PATH_FOR[a.objectType];
  const href = path ? `${path}/${a.objectId}` : undefined;

  switch (a.verb) {
    case "created":
      return {
        text: `Created ${typeLabel} ${name}`,
        href,
        icon: FilePlus,
        tone: "positive",
      };
    case "updated":
      return {
        text: `Updated ${typeLabel} ${name}`,
        href,
        icon: FilePen,
        tone: "neutral",
      };
    case "deleted":
      return {
        text: `Deleted ${typeLabel} ${name}`,
        icon: Trash2,
        tone: "danger",
      };
    case "restored":
      return {
        text: `Restored ${typeLabel} ${name}`,
        href,
        icon: RotateCcw,
        tone: "positive",
      };
    case "stage_changed":
      return {
        text: `Moved ${name} from ${meta.from ?? "?"} to ${meta.to ?? "?"}`,
        href,
        icon: TrendingUp,
        tone:
          meta.to === "won"
            ? "positive"
            : meta.to === "lost"
              ? "warn"
              : "neutral",
      };
    case "completed":
      return {
        text: `Completed task ${name}`,
        icon: CheckCircle2,
        tone: "positive",
      };
    case "note_added": {
      // A "note" can also be a logged call, WhatsApp, SMS or meeting report.
      const kind = meta.kind as NoteKind | undefined;
      if (kind && kind !== "note") {
        const kindMeta = NOTE_KIND_META[kind];
        return {
          text: `Logged a ${kindMeta.label.toLowerCase()} on ${typeLabel}`,
          href,
          icon: kindMeta.icon,
          tone: "neutral",
        };
      }
      return {
        text: `Added a note to ${typeLabel}`,
        href,
        icon: FileText,
        tone: "neutral",
      };
    }
    case "assigned":
      return {
        text: `Assigned ${typeLabel} ${name}`,
        href,
        icon: UserPlus,
        tone: "neutral",
      };
    default:
      return {
        text: `${a.verb} ${typeLabel}`,
        icon: FilePen,
        tone: "neutral",
      };
  }
}

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function relativeTime(d: Date): string {
  const seconds = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return RELATIVE.format(seconds, "second");
  if (abs < 3600) return RELATIVE.format(Math.round(seconds / 60), "minute");
  if (abs < 86400) return RELATIVE.format(Math.round(seconds / 3600), "hour");
  if (abs < 604800) return RELATIVE.format(Math.round(seconds / 86400), "day");
  return RELATIVE.format(Math.round(seconds / 604800), "week");
}

export const TONE_CLASSES: Record<ActivityDescription["tone"], string> = {
  neutral: "bg-muted text-muted-foreground",
  positive: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  warn: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  danger: "bg-rose-500/10 text-rose-700 dark:text-rose-400",
};
