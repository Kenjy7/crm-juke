"use client";

import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { useSyncExternalStore } from "react";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

const noopSubscribe = () => () => {};

export function ModeToggleItems() {
  const { theme, setTheme } = useTheme();
  // false on the server and during hydration, true afterwards, so the
  // check mark never mismatches the server-rendered HTML.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
        Theme
      </DropdownMenuLabel>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <DropdownMenuItem
          key={value}
          closeOnClick={false}
          onClick={() => setTheme(value)}
        >
          <Icon className="size-4" />
          {label}
          {mounted && theme === value && (
            <Check className="ml-auto size-4" />
          )}
        </DropdownMenuItem>
      ))}
    </DropdownMenuGroup>
  );
}
