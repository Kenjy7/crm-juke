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
      { href: "/settings/billing", label: "Billing" },
      { href: "/settings/issuer", label: "Issuer" },
      { href: "/settings/profile", label: "Profile" },
    ],
  },
  {
    label: "Records",
    items: [
      { href: "/settings/pipelines", label: "Pipelines" },
      { href: "/settings/custom-fields", label: "Custom fields" },
      { href: "/settings/tags", label: "Tags" },
      { href: "/settings/templates", label: "Item templates" },
      { href: "/settings/calendar", label: "Calendars" },
      { href: "/settings/dedup", label: "Find duplicates" },
    ],
  },
  {
    label: "Automation",
    items: [
      { href: "/settings/automations", label: "Automations" },
      { href: "/settings/forms", label: "Lead forms" },
    ],
  },
  {
    label: "Developer",
    items: [
      { href: "/settings/api", label: "API" },
      { href: "/settings/webhooks", label: "Webhooks" },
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
