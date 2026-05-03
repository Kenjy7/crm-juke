"use client";

import {
  BarChart3,
  Briefcase,
  Building2,
  CheckSquare,
  FileText,
  KanbanSquare,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import type { CommandIndex } from "@/features/command-palette/queries";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/contacts", label: "Contacts", icon: Users },
  { href: "/deals", label: "Deals", icon: Briefcase },
  { href: "/deals/kanban", label: "Pipeline", icon: KanbanSquare },
  { href: "/quotes", label: "Quotes", icon: FileText },
  { href: "/invoices", label: "Invoices", icon: Receipt },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings/workspace", label: "Settings", icon: Settings },
] as const;

const PaletteContext = createContext<{
  open: () => void;
} | null>(null);

export function useCommandPalette() {
  const ctx = useContext(PaletteContext);
  if (!ctx)
    throw new Error("useCommandPalette must be used inside CommandPalette");
  return ctx;
}

export function CommandPalette({
  index,
  children,
}: {
  index: CommandIndex;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const isModK =
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        (e.key === "k" || e.key === "K" || e.code === "KeyK");
      if (!isModK) return;
      e.preventDefault();
      e.stopPropagation();
      setOpen((v) => !v);
    };
    document.addEventListener("keydown", onKey, { capture: true });
    return () =>
      document.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  const go = useCallback(
    (href: string) => {
      setOpen(false);
      router.push(href);
    },
    [router],
  );

  return (
    <PaletteContext.Provider value={{ open: () => setOpen(true) }}>
      {children}

      <CommandDialog
        open={open}
        onOpenChange={setOpen}
        title="Command palette"
        description="Search and navigate the workspace."
      >
        <CommandInput placeholder="Search companies, contacts, deals, tasks…" />
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          <CommandGroup heading="Navigate">
            {NAV.map(({ href, label, icon: Icon }) => (
              <CommandItem
                key={href}
                value={`navigate ${label}`}
                onSelect={() => go(href)}
              >
                <Icon className="size-4" />
                {label}
              </CommandItem>
            ))}
          </CommandGroup>

          {index.companies.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Companies">
                {index.companies.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={`company ${c.name} ${c.id}`}
                    onSelect={() => go(`/companies/${c.id}`)}
                  >
                    <Building2 className="size-4" />
                    {c.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {index.contacts.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Contacts">
                {index.contacts.map((c) => (
                  <CommandItem
                    key={c.id}
                    value={`contact ${c.name} ${c.id}`}
                    onSelect={() => go(`/contacts/${c.id}`)}
                  >
                    <Users className="size-4" />
                    {c.name}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {index.deals.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Deals">
                {index.deals.map((d) => (
                  <CommandItem
                    key={d.id}
                    value={`deal ${d.title} ${d.id}`}
                    onSelect={() => go(`/deals/${d.id}`)}
                  >
                    <Briefcase className="size-4" />
                    {d.title}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {index.tasks.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Tasks">
                {index.tasks.map((t) => (
                  <CommandItem
                    key={t.id}
                    value={`task ${t.title} ${t.id}`}
                    onSelect={() => go("/tasks")}
                  >
                    <CheckSquare className="size-4" />
                    <span className={t.completed ? "line-through" : ""}>
                      {t.title}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {index.quotes.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Quotes">
                {index.quotes.map((q) => (
                  <CommandItem
                    key={q.id}
                    value={`quote ${q.number} ${q.title ?? ""} ${q.companyName ?? ""}`}
                    onSelect={() => go(`/quotes/${q.id}`)}
                  >
                    <FileText className="size-4" />
                    <span className="font-mono">{q.number}</span>
                    {q.companyName && (
                      <span className="text-muted-foreground ml-2 truncate">
                        {q.companyName}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          {index.invoices.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Invoices">
                {index.invoices.map((i) => (
                  <CommandItem
                    key={i.id}
                    value={`invoice ${i.number} ${i.title ?? ""} ${i.companyName ?? ""}`}
                    onSelect={() => go(`/invoices/${i.id}`)}
                  >
                    <Receipt className="size-4" />
                    <span className="font-mono">{i.number}</span>
                    {i.companyName && (
                      <span className="text-muted-foreground ml-2 truncate">
                        {i.companyName}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>
    </PaletteContext.Provider>
  );
}
