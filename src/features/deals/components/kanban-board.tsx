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
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { updateDealStageAction } from "@/features/deals/actions";
import { STAGE_LABELS } from "@/features/deals/components/stage-badge";
import type { DealListItem } from "@/features/deals/queries";
import { DEAL_STAGES, type DealStage } from "@/features/deals/schemas";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

const STAGE_HEADERS: Record<DealStage, { dot: string; ring: string }> = {
  new: { dot: "bg-zinc-400", ring: "ring-zinc-200 dark:ring-zinc-800" },
  qualified: { dot: "bg-blue-500", ring: "ring-blue-200 dark:ring-blue-900/40" },
  proposal: {
    dot: "bg-amber-500",
    ring: "ring-amber-200 dark:ring-amber-900/40",
  },
  won: {
    dot: "bg-emerald-500",
    ring: "ring-emerald-200 dark:ring-emerald-900/40",
  },
  lost: { dot: "bg-rose-500", ring: "ring-rose-200 dark:ring-rose-900/40" },
};

type Card = {
  id: string;
  title: string;
  valueCents: bigint;
  currency: string;
  stage: DealStage;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  contactName: string | null;
};

function toCard(item: DealListItem): Card {
  return {
    id: item.deal.id,
    title: item.deal.title,
    valueCents: item.deal.valueCents,
    currency: item.deal.currency,
    stage: item.deal.stage,
    companyId: item.deal.companyId,
    companyName: item.companyName,
    contactId: item.deal.contactId,
    contactName: [item.contactFirstName, item.contactLastName]
      .filter(Boolean)
      .join(" ") || null,
  };
}

export function KanbanBoard({ rows }: { rows: DealListItem[] }) {
  const [cards, setCards] = useState<Card[]>(() => rows.map(toCard));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const update = useAction(updateDealStageAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      // Revert by re-syncing from server-provided rows.
      setCards(rows.map(toCard));
    },
  });

  const onDragEnd = (event: DragEndEvent) => {
    const id = String(event.active.id);
    const overStage = event.over?.id ? String(event.over.id) : null;
    if (!overStage || !DEAL_STAGES.includes(overStage as DealStage)) return;

    const targetStage = overStage as DealStage;
    const card = cards.find((c) => c.id === id);
    if (!card || card.stage === targetStage) return;

    setCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, stage: targetStage } : c)),
    );

    update.execute({ id, stage: targetStage });
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {DEAL_STAGES.map((stage) => {
          const stageCards = cards.filter((c) => c.stage === stage);
          const total = stageCards.reduce(
            (sum, c) => sum + c.valueCents,
            0n,
          );
          return (
            <Column
              key={stage}
              stage={stage}
              count={stageCards.length}
              total={total}
              currency={stageCards[0]?.currency ?? "EUR"}
            >
              {stageCards.map((card) => (
                <DealCard key={card.id} card={card} />
              ))}
            </Column>
          );
        })}
      </div>
    </DndContext>
  );
}

function Column({
  stage,
  count,
  total,
  currency,
  children,
}: {
  stage: DealStage;
  count: number;
  total: bigint;
  currency: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const style = STAGE_HEADERS[stage];

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "bg-muted/30 flex h-full min-h-[60vh] flex-col gap-2 rounded-lg p-2 ring-1 ring-transparent transition-colors",
        isOver && `bg-muted/60 ring-2 ${style.ring}`,
      )}
    >
      <div className="flex items-center justify-between gap-2 px-1.5 py-1">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", style.dot)} />
          <span className="text-sm font-medium">
            {STAGE_LABELS[stage]}
          </span>
          <span className="text-muted-foreground text-xs">{count}</span>
        </div>
        <span className="text-muted-foreground text-xs tabular-nums">
          {formatCents(total, currency)}
        </span>
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </div>
  );
}

function DealCard({ card }: { card: Card }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
      }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card hover:bg-accent/30 group relative cursor-grab rounded-md border p-3 text-sm shadow-sm transition-colors active:cursor-grabbing",
        isDragging && "opacity-50",
      )}
      {...attributes}
      {...listeners}
    >
      <div className="font-medium">{card.title}</div>
      <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
        <span className="tabular-nums">
          {formatCents(card.valueCents, card.currency)}
        </span>
        {card.companyName && (
          <span className="truncate">{card.companyName}</span>
        )}
      </div>
      {/* Click target on top to navigate (won't fire while dragging) */}
      <Link
        href={`/deals/${card.id}`}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute right-2 top-2 opacity-0 group-hover:opacity-100 text-xs text-muted-foreground hover:text-foreground hover:underline"
      >
        Open
      </Link>
    </div>
  );
}
