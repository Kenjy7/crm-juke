"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const SECTIONS = [
  {
    label: "General",
    items: [
      { href: "/settings/workspace", label: "Workspace" },
      { href: "/settings/members", label: "Members" },
      { href: "/settings/issuer", label: "Issuer" },
      { href: "/settings/profile", label: "Profile" },
      { href: "/settings/email", label: "Email" },
    ],
  },
  {
    label: "Records",
    items: [
      { href: "/settings/pipelines", label: "Pipelines" },
      { href: "/settings/tags", label: "Tags" },
      { href: "/settings/templates", label: "Item templates" },
    ],
  },
  {
    label: "Maintenance",
    items: [
      { href: "/settings/data", label: "Import / Export" },
      { href: "/settings/trash", label: "Trash" },
    ],
  },
] as const;

export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-5">
      {SECTIONS.map((section) => (
        <div key={section.label}>
          <p className="text-muted-foreground mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider">
            {section.label}
          </p>
          <div className="flex flex-col">
            {section.items.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-md px-2 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-accent text-foreground font-medium"
                      : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
