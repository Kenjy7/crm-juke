"use client";

import { Banknote, ChevronDown, Check } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function CurrencySwitcher({
  active,
  available,
}: {
  active: string;
  available: string[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

  if (available.length <= 1) {
    return (
      <span className="text-muted-foreground inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs">
        <Banknote className="size-3.5" />
        {active}
      </span>
    );
  }

  const select = (currency: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("currency", currency);
    router.push(`/analytics?${params.toString()}`);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm">
            <Banknote className="size-4" />
            {active}
            <ChevronDown className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {available.map((c) => (
          <DropdownMenuItem
            key={c}
            onSelect={() => select(c)}
            className="font-mono"
          >
            {c}
            {c === active && (
              <Check className="ml-auto size-4 opacity-70" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
