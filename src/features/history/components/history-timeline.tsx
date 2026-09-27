import {
  ArrowDown,
  ArrowUp,
  CalendarCheck,
  FileText,
  type LucideIcon,
  Paperclip,
  Receipt,
} from "lucide-react";
import Link from "next/link";
import { ATTACHMENT_CATEGORY_LABELS } from "@/features/attachments/schemas";
import type { HistoryItem } from "@/features/history/queries";
import { InvoiceStatusBadge } from "@/features/invoices/components/status-badge";
import { NoteItem } from "@/features/notes/components/note-item";
import { QuoteStatusBadge } from "@/features/quotes/components/status-badge";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function Bubble({
  icon: Icon,
  className,
}: {
  icon: LucideIcon;
  className: string;
}) {
  return (
    <span
      className={cn(
        "ring-background relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full ring-4",
        className,
      )}
    >
      <Icon className="size-3.5" />
    </span>
  );
}

export function HistoryTimeline({ items }: { items: HistoryItem[] }) {
  if (items.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nothing logged for this customer yet.
      </p>
    );
  }

  return (
    <ol className="relative space-y-4">
      <span
        aria-hidden
        className="bg-border absolute top-0 bottom-0 left-[11px] w-px"
      />
      {items.map((item) => (
        <li key={`${item.type}-${item.id}`} className="relative">
          <HistoryEntry item={item} />
        </li>
      ))}
    </ol>
  );
}

function HistoryEntry({ item }: { item: HistoryItem }) {
  // Notes stay interactive — they're the one thing you edit from here.
  if (item.type === "note") return <NoteItem note={item.note} />;

  switch (item.type) {
    case "email":
      return (
        <Row
          icon={item.direction === "inbound" ? ArrowDown : ArrowUp}
          className={
            item.direction === "inbound"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
              : "bg-blue-500/10 text-blue-700 dark:text-blue-400"
          }
          title={item.subject ?? "(no subject)"}
          meta={`${fmt.format(item.at)} · ${
            item.direction === "inbound"
              ? `from ${item.fromName ?? item.fromEmail}`
              : `to ${item.toEmails.join(", ")}`
          }`}
          body={item.body}
        />
      );
    case "meeting":
      return (
        <Row
          icon={CalendarCheck}
          className="bg-amber-500/10 text-amber-700 dark:text-amber-400"
          title={item.title}
          meta={[
            item.allDay
              ? dateFmt.format(item.at)
              : `${fmt.format(item.at)}–${new Intl.DateTimeFormat("en-GB", {
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(item.endsAt)}`,
            item.location,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      );
    case "quote":
      return (
        <Row
          icon={FileText}
          className="bg-sky-500/10 text-sky-700 dark:text-sky-400"
          title={`Quote ${item.number}${item.title ? ` — ${item.title}` : ""}`}
          href={`/quotes/${item.id}`}
          meta={`${dateFmt.format(item.at)} · ${formatCents(
            item.totalCents,
            item.currency,
          )}`}
          badge={<QuoteStatusBadge status={item.status} />}
        />
      );
    case "invoice":
      return (
        <Row
          icon={Receipt}
          className="bg-violet-500/10 text-violet-700 dark:text-violet-400"
          title={`Invoice ${item.number}${item.title ? ` — ${item.title}` : ""}`}
          href={`/invoices/${item.id}`}
          meta={`${dateFmt.format(item.at)} · ${formatCents(
            item.totalCents,
            item.currency,
          )}`}
          badge={<InvoiceStatusBadge status={item.status} />}
        />
      );
    case "file":
      return (
        <Row
          icon={Paperclip}
          className="bg-muted text-muted-foreground"
          title={item.fileName}
          meta={`${dateFmt.format(item.at)} · ${
            ATTACHMENT_CATEGORY_LABELS[item.category]
          }`}
        />
      );
  }
}

function Row({
  icon,
  className,
  title,
  href,
  meta,
  body,
  badge,
}: {
  icon: LucideIcon;
  className: string;
  title: string;
  href?: string;
  meta: string;
  body?: string | null;
  badge?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <Bubble icon={icon} className={className} />
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {href ? (
            <Link href={href} className="text-sm font-medium hover:underline">
              {title}
            </Link>
          ) : (
            <span className="text-sm font-medium">{title}</span>
          )}
          {badge}
        </div>
        {body && (
          <p className="text-muted-foreground mt-1 line-clamp-4 whitespace-pre-wrap text-sm">
            {body}
          </p>
        )}
        <p className="text-muted-foreground mt-0.5 text-xs">{meta}</p>
      </div>
    </div>
  );
}
