"use client";

import {
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useAction } from "next-safe-action/hooks";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { updateLeadStatusAction } from "@/features/leads/actions";
import { LeadDetailsSheet } from "@/features/leads/components/lead-details-sheet";
import { LEAD_STATUS_DOT } from "@/features/leads/components/lead-status-badge";
import { SequenceBadge } from "@/features/outreach/components/sequence-badge";
import type { LeadListItem } from "@/features/leads/queries";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  type LeadStatus,
} from "@/features/leads/schemas";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

// Age of a lead in whole days. Mirrors computeRisk() on the deals board:
// kept at module scope so the card body stays a plain render.
function ageInDays(createdAt: Date): number {
  return Math.floor((Date.now() - createdAt.getTime()) / DAY_MS);
}

type Card = {
  id: string;
  name: string;
  status: LeadStatus;
  email: string | null;
  companyId: string | null;
  companyName: string | null;
  source: string | null;
  formName: string | null;
  message: string | null;
  outreach: LeadListItem["outreach"];
  createdAt: Date;
};

function toCard(item: LeadListItem): Card {
  const c = item.contact;
  return {
    id: c.id,
    name: [c.firstName, c.lastName].filter(Boolean).join(" "),
    // Rows come from listLeads(), which filters on a non-null status.
    status: (c.leadStatus ?? "new") as LeadStatus,
    email: c.email,
    companyId: c.companyId,
    companyName: item.companyName,
    source: c.leadSource,
    formName: item.formName,
    message: item.submission?.message?.trim() || null,
    outreach: item.outreach,
    createdAt: c.createdAt,
  };
}

export function LeadsBoard({ rows }: { rows: LeadListItem[] }) {
  // Cards stay derived from server data; a drag only records an optimistic
  // status override. That way a revalidate (a new lead, a change someone
  // else made) shows up without an effect syncing two copies of the truth.
  const [overrides, setOverrides] = useState<Record<string, LeadStatus>>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const openLead = rows.find((r) => r.contact.id === openId) ?? null;

  const cards = useMemo(
    () =>
      rows.map((row) => {
        const card = toCard(row);
        const override = overrides[card.id];
        return override ? { ...card, status: override } : card;
      }),
    [rows, overrides],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const update = useAction(updateLeadStatusAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      setOverrides({});
    },
  });

  const onDragEnd = (event: DragEndEvent) => {
    const id = String(event.active.id);
    const over = event.over?.id ? String(event.over.id) : null;
    if (!over) return;
    const status = LEAD_STATUSES.find((s) => s === over);
    if (!status) return;

    const card = cards.find((c) => c.id === id);
    if (!card || card.status === status) return;

    setOverrides((prev) => ({ ...prev, [id]: status }));
    update.execute({ id, status });
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid gap-4 overflow-x-auto md:grid-cols-3 xl:grid-cols-5">
        {LEAD_STATUSES.map((status) => {
          const statusCards = cards.filter((c) => c.status === status);
          return (
            <Column
              key={status}
              status={status}
              count={statusCards.length}
            >
              {statusCards.map((card) => (
                <LeadCard
                  key={card.id}
                  card={card}
                  onOpen={() => setOpenId(card.id)}
                />
              ))}
            </Column>
          );
        })}
      </div>
      <LeadDetailsSheet
        lead={openLead}
        onOpenChange={(open) => {
          if (!open) setOpenId(null);
        }}
      />
    </DndContext>
  );
}

function Column({
  status,
  count,
  children,
}: {
  status: LeadStatus;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "bg-muted/30 flex h-full min-h-[50vh] flex-col gap-2 rounded-lg p-2 ring-1 ring-transparent transition-colors",
        isOver && "bg-muted/60 ring-2 ring-foreground/10",
      )}
    >
      <div className="flex items-center gap-2 px-1.5 py-1">
        <span
          className={cn("size-2 rounded-full", LEAD_STATUS_DOT[status])}
        />
        <span className="text-sm font-medium">
          {LEAD_STATUS_LABELS[status]}
        </span>
        <span className="text-muted-foreground text-xs">{count}</span>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function LeadCard({ card, onOpen }: { card: Card; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const ageDays = ageInDays(card.createdAt);
  const stale = card.status === "new" && ageDays >= 2;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card hover:bg-accent/30 group relative cursor-grab overflow-hidden rounded-md border p-3 text-sm shadow-sm transition-colors active:cursor-grabbing",
        isDragging && "opacity-50",
      )}
      {...attributes}
      {...listeners}
      // The pointer sensor only starts a drag after 4px of movement, so a
      // plain click still lands here and opens the full lead.
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter") onOpen();
      }}
    >
      <div className="break-words font-medium">{card.name}</div>
      {card.companyName && (
        <div className="text-muted-foreground mt-0.5 truncate text-xs">
          {card.companyName}
        </div>
      )}
      <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
        <span className="truncate">
          {card.source ?? card.formName ?? "—"}
        </span>
        <span
          className={cn(
            "tabular-nums",
            stale && "text-amber-700 dark:text-amber-400",
          )}
          title={card.createdAt.toISOString().slice(0, 10)}
        >
          {ageDays === 0 ? "today" : `${ageDays}d`}
        </span>
      </div>
      {card.outreach && <SequenceBadge summary={card.outreach} className="mt-1.5" />}
      {card.message && (
        <p className="text-muted-foreground mt-1.5 line-clamp-2 break-words text-xs">
          {card.message}
        </p>
      )}
    </div>
  );
}
