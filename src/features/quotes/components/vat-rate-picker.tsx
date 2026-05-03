"use client";

import { ChevronDown } from "lucide-react";
import { forwardRef } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { BE_VAT_PRESETS } from "@/features/quotes/vat";
import { cn } from "@/lib/utils";

type Props = React.ComponentProps<typeof Input> & {
  onPresetSelect?: (rate: number) => void;
};

// VAT rate input with a one-click preset dropdown for Belgian rates.
// The Input itself stays a free-text field so custom rates still work.
export const VatRatePicker = forwardRef<HTMLInputElement, Props>(
  function VatRatePicker(
    { className, onPresetSelect, ...inputProps },
    ref,
  ) {
    return (
      <div className="relative flex items-center">
        <Input
          ref={ref}
          inputMode="decimal"
          className={cn("pr-7 text-right tabular-nums", className)}
          {...inputProps}
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <button
                type="button"
                aria-label="Pick VAT rate"
                className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex w-6 items-center justify-center"
              >
                <ChevronDown className="size-3.5" />
              </button>
            }
          />
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Belgian rates</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {BE_VAT_PRESETS.map((preset) => (
              <DropdownMenuItem
                key={preset.value}
                onSelect={() => onPresetSelect?.(preset.value)}
              >
                <span className="font-mono">{preset.label}</span>
                <span className="text-muted-foreground ml-2 truncate text-xs">
                  {preset.hint}
                </span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  },
);
