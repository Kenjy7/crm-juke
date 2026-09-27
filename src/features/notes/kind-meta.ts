import {
  CalendarCheck,
  type LucideIcon,
  MessageCircle,
  MessageSquare,
  Phone,
  StickyNote,
} from "lucide-react";
import type { NoteKind } from "./schemas";

export const NOTE_KIND_META: Record<
  NoteKind,
  { label: string; icon: LucideIcon; className: string }
> = {
  note: {
    label: "Note",
    icon: StickyNote,
    className: "bg-muted text-muted-foreground",
  },
  call: {
    label: "Call",
    icon: Phone,
    className: "bg-sky-500/10 text-sky-700 dark:text-sky-400",
  },
  whatsapp: {
    label: "WhatsApp",
    icon: MessageCircle,
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  sms: {
    label: "SMS",
    icon: MessageSquare,
    className: "bg-violet-500/10 text-violet-700 dark:text-violet-400",
  },
  meeting: {
    label: "Meeting",
    icon: CalendarCheck,
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
};

// <input type="datetime-local"> wants local wall time, not an ISO instant.
export function toDateTimeLocal(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}
