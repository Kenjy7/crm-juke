"use client";

import {
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  Clock,
  FileText,
  Inbox,
  KanbanSquare,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Receipt,
  RefreshCw,
  Search,
  Settings,
  Target,
  UserPlus,
  Users,
  Workflow,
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
import { WorkspaceSwitcher } from "@/features/workspaces/components/workspace-switcher";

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
      { href: "/leads", label: "Leads", icon: UserPlus },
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
    label: "Marketing",
    items: [
      { href: "/marketing", label: "Campaigns", icon: Megaphone },
      { href: "/marketing/segments", label: "Segments", icon: Target },
      { href: "/marketing/sequences", label: "Sequences", icon: Workflow },
    ],
  },
  {
    label: "Service",
    items: [
      { href: "/tickets", label: "Tickets", icon: LifeBuoy },
      { href: "/kb", label: "Knowledge base", icon: BookOpen },
    ],
  },
] as const;

const ACCOUNT_NAV = [
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function AppSidebar({
  activeWorkspaceId,
  workspaces,
  userEmail,
}: {
  activeWorkspaceId: string;
  workspaces: { workspaceId: string; workspaceName: string }[];
  userEmail: string;
}) {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <WorkspaceSwitcher
          activeWorkspaceId={activeWorkspaceId}
          workspaces={workspaces}
        />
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
