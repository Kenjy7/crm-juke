"use client";

import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  FileText,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Users,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
} from "@/components/ui/sidebar";
import { NavLink } from "@/components/app/nav-link";
import { UserMenu } from "@/components/app/user-menu";

const NAV_GROUPS = [
  {
    label: "Daily",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/search", label: "Search", icon: Search },
      { href: "/inbox", label: "Inbox", icon: Inbox },
      { href: "/tasks", label: "Tasks", icon: CheckSquare },
      { href: "/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "CRM",
    items: [
      { href: "/companies", label: "Companies", icon: Building2 },
      { href: "/contacts", label: "Contacts", icon: Users },
      { href: "/deals", label: "Deals", icon: Briefcase },
      { href: "/deals/kanban", label: "Pipeline", icon: KanbanSquare },
    ],
  },
  {
    label: "Sales",
    items: [
      { href: "/quotes", label: "Quotes", icon: FileText },
      { href: "/invoices", label: "Invoices", icon: Receipt },
      { href: "/recurring", label: "Recurring", icon: RefreshCw },
      { href: "/time", label: "Time", icon: Clock },
    ],
  },
  {
    label: "Insights",
    items: [{ href: "/analytics", label: "Analytics", icon: BarChart3 }],
  },
] as const;

const ACCOUNT_NAV = [
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppSidebar({
  workspaceName,
  userEmail,
}: {
  workspaceName: string;
  userEmail: string;
}) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold">
            {workspaceName.slice(0, 1).toUpperCase()}
          </div>
          <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
            <span className="truncate font-semibold">{workspaceName}</span>
            <span className="text-muted-foreground truncate text-xs">
              CRM Juke
            </span>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        {NAV_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => (
                <NavLink key={item.href} {...item} />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
        <SidebarGroup className="mt-auto">
          <SidebarGroupLabel>Account</SidebarGroupLabel>
          <SidebarMenu>
            {ACCOUNT_NAV.map((item) => (
              <NavLink key={item.href} {...item} />
            ))}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <UserMenu email={userEmail} />
      </SidebarFooter>
    </Sidebar>
  );
}
