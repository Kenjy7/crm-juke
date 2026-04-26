"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/settings/workspace", label: "Workspace" },
  { href: "/settings/issuer", label: "Issuer" },
  { href: "/settings/profile", label: "Profile" },
  { href: "/settings/data", label: "Data" },
  { href: "/settings/trash", label: "Trash" },
] as const;

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <div className="border-border/60 flex gap-1 border-b">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "relative -mb-px px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {active && (
              <span className="bg-foreground absolute right-0 bottom-0 left-0 h-0.5 rounded-full" />
            )}
          </Link>
        );
      })}
    </div>
  );
}
