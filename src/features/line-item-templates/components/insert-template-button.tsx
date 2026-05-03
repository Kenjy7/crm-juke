"use client";

import { ChevronDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { LineItemTemplateRow } from "@/features/line-item-templates/queries";
import { centsToInput, formatCents } from "@/lib/format";

export type InsertedLine = {
  description: string;
  quantity: string;
  unitPrice: string;
  vatRate: string;
};

export function InsertTemplateButton({
  templates,
  onInsert,
}: {
  templates: LineItemTemplateRow[];
  onInsert: (line: InsertedLine) => void;
}) {
  if (templates.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm" type="button">
            <Sparkles className="size-4" />
            Insert template
            <ChevronDown className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Saved line items</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {templates.map((t) => (
          <DropdownMenuItem
            key={t.id}
            onSelect={() =>
              onInsert({
                description: t.description,
                quantity: String(Number(t.defaultQuantity)),
                unitPrice: centsToInput(t.defaultUnitPriceCents),
                vatRate: String(Number(t.defaultVatRate)),
              })
            }
          >
            <div className="flex w-full flex-col gap-0.5">
              <span className="font-medium">{t.name}</span>
              <span className="text-muted-foreground text-xs tabular-nums">
                {Number(t.defaultQuantity)} ×{" "}
                {formatCents(t.defaultUnitPriceCents)} · {Number(t.defaultVatRate)}%
              </span>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
