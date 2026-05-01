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
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { updateDealStageByIdAction } from "@/features/deals/actions";
import type { DealListItem } from "@/features/deals/queries";
import type { DealStage } from "@/features/deals/schemas";
import type { PipelineStage } from "@/lib/db/schema";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

const COLOR_BG: Record<string, string> = {
  zinc: "bg-zinc-400",
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  emerald: "bg-emerald-500",
  rose: "bg-rose-500",
  violet: "bg-violet-500",
  cyan: "bg-cyan-500",
  fuchsia: "bg-fuchsia-500",
};

const COLOR_RING: Record<string, string> = {
  zinc: "ring-zinc-200 dark:ring-zinc-800",
  blue: "ring-blue-200 dark:ring-blue-900/40",
  amber: "ring-amber-200 dark:ring-amber-900/40",
  emerald: "ring-emerald-200 dark:ring-emerald-900/40",
  rose: "ring-rose-200 dark:ring-rose-900/40",
  violet: "ring-violet-200 dark:ring-violet-900/40",
  cyan: "ring-cyan-200 dark:ring-cyan-900/40",
  fuchsia: "ring-fuchsia-200 dark:ring-fuchsia-900/40",
};

type Card = {
  id: string;
  title: string;
  valueCents: bigint;
  currency: string;
  stage: DealStage;
  stageId: string | null;
  companyId: string | null;
  companyName: string | null;
  contactId: string | null;
  contactName: string | null;
  updatedAt: Date;
  expectedCloseDate: string | null;
};

function toCard(item: DealListItem): Card {
  return {
    id: item.deal.id,
    title: item.deal.title,
    valueCents: item.deal.valueCents,
    currency: item.deal.currency,
    stage: item.deal.stage,
    stageId: item.deal.stageId ?? null,
    companyId: item.deal.companyId,
    companyName: item.companyName,
    contactId: item.deal.contactId,
    contactName: [item.contactFirstName, item.contactLastName]
      .filter(Boolean)
      .join(" ") || null,
    updatedAt: item.deal.updatedAt,
    expectedCloseDate: item.deal.expectedCloseDate,
  };
}

const DAY_MS = 86_400_000;

type Risk =
  | { level: "overdue"; label: string }
  | { level: "cold"; label: string }
  | { level: "warm"; label: string }
  | null;

function computeRisk(card: Card, isClosed: boolean): Risk {
  if (isClosed) return null;
  const now = Date.now();
  const todayIso = new Date().toISOString().slice(0, 10);

  if (card.expectedCloseDate && card.expectedCloseDate < todayIso) {
    return {
      level: "overdue",
      label: `Past expected close (${card.expectedCloseDate})`,
    };
  }
  const days = Math.floor((now - card.updatedAt.getTime()) / DAY_MS);
  if (days >= 14) return { level: "cold", label: `${days} days idle` };
  if (days >= 7) return { level: "warm", label: `${days} days idle` };
  return null;
}

const RISK_BAR: Record<Exclude<Risk, null>["level"], string> = {
  overdue: "bg-rose-500",
  cold: "bg-amber-500",
  warm: "bg-zinc-300 dark:bg-zinc-600",
};

const RISK_TEXT: Record<Exclude<Risk, null>["level"], string> = {
  overdue: "text-rose-700 dark:text-rose-400",
  cold: "text-amber-700 dark:text-amber-400",
  warm: "text-muted-foreground",
};

// Maps a deal's enum stage onto a stage in the rendered pipeline. Used as
// a fallback when a deal hasn't been assigned a stageId yet (legacy data).
function fallbackStageId(
  stage: DealStage,
  stages: PipelineStage[],
): string | null {
  const lower = stage.toLowerCase();
  const byName = stages.find((s) => s.name.toLowerCase() === lower);
  if (byName) return byName.id;
  if (stage === "won") {
    const won = stages.find((s) => s.kind === "won");
    if (won) return won.id;
  }
  if (stage === "lost") {
    const lost = stages.find((s) => s.kind === "lost");
    if (lost) return lost.id;
  }
  return stages[0]?.id ?? null;
}

export function KanbanBoard({
  rows,
  stages,
}: {
  rows: DealListItem[];
  stages: PipelineStage[];
}) {
  const [cards, setCards] = useState<Card[]>(() => rows.map(toCard));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  const update = useAction(updateDealStageByIdAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      setCards(rows.map(toCard));
    },
  });

  const stageIds = useMemo(() => new Set(stages.map((s) => s.id)), [stages]);

  const onDragEnd = (event: DragEndEvent) => {
    const id = String(event.active.id);
    const overStageId = event.over?.id ? String(event.over.id) : null;
    if (!overStageId || !stageIds.has(overStageId)) return;

    const card = cards.find((c) => c.id === id);
    if (!card) return;
    const currentStageId =
      card.stageId ?? fallbackStageId(card.stage, stages);
    if (currentStageId === overStageId) return;

    setCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, stageId: overStageId } : c)),
    );

    update.execute({ id, stageId: overStageId });
  };

  if (stages.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No pipeline stages defined yet — go to Settings → Pipelines.
      </p>
    );
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div
        className="grid gap-4"
        style={{
          gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))`,
        }}
      >
        {stages.map((stage) => {
          const stageCards = cards.filter(
            (c) =>
              (c.stageId ?? fallbackStageId(c.stage, stages)) === stage.id,
          );
          const total = stageCards.reduce(
            (sum, c) => sum + c.valueCents,
            0n,
          );
          return (
            <Column
              key={stage.id}
              stage={stage}
              count={stageCards.length}
              total={total}
              currency={stageCards[0]?.currency ?? "EUR"}
            >
              {stageCards.map((card) => (
                <DealCard
                  key={card.id}
                  card={card}
                  isClosed={stage.kind !== "open"}
                />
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
  stage: PipelineStage;
  count: number;
  total: bigint;
  currency: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });
  const dot = COLOR_BG[stage.color] ?? "bg-zinc-400";
  const ring = COLOR_RING[stage.color] ?? "ring-zinc-200 dark:ring-zinc-800";

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "bg-muted/30 flex h-full min-h-[60vh] flex-col gap-2 rounded-lg p-2 ring-1 ring-transparent transition-colors",
        isOver && `bg-muted/60 ring-2 ${ring}`,
      )}
    >
      <div className="flex items-center justify-between gap-2 px-1.5 py-1">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", dot)} />
          <span className="text-sm font-medium">{stage.name}</span>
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

function DealCard({ card, isClosed }: { card: Card; isClosed: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: card.id });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const risk = computeRisk(card, isClosed);

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "bg-card hover:bg-accent/30 group relative cursor-grab overflow-hidden rounded-md border p-3 pl-3.5 text-sm shadow-sm transition-colors active:cursor-grabbing",
        isDragging && "opacity-50",
      )}
      {...attributes}
      {...listeners}
      title={risk?.label}
    >
      {risk && (
        <span
          className={cn(
            "absolute left-0 top-0 h-full w-1",
            RISK_BAR[risk.level],
          )}
          aria-hidden
        />
      )}
      <div className="font-medium">{card.title}</div>
      <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
        <span className="tabular-nums">
          {formatCents(card.valueCents, card.currency)}
        </span>
        {card.companyName && (
          <span className="truncate">{card.companyName}</span>
        )}
      </div>
      {risk && (
        <p className={cn("mt-1 text-[11px]", RISK_TEXT[risk.level])}>
          {risk.label}
        </p>
      )}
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
