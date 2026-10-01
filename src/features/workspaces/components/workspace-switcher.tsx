"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { switchWorkspaceAction } from "@/features/workspaces/actions";

type WorkspaceOption = { workspaceId: string; workspaceName: string };

function WorkspaceBadge({ name }: { name: string }) {
  return (
    <div className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-semibold">
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

export function WorkspaceSwitcher({
  activeWorkspaceId,
  workspaces,
}: {
  activeWorkspaceId: string;
  workspaces: WorkspaceOption[];
}) {
  const active =
    workspaces.find((w) => w.workspaceId === activeWorkspaceId) ??
    workspaces[0];
  const { execute, isExecuting } = useAction(switchWorkspaceAction, {
    onError: ({ error }) =>
      toast.error(error.serverError ?? "Could not switch workspace"),
  });

  const label = (
    <>
      <WorkspaceBadge name={active?.workspaceName ?? "?"} />
      <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
        <span className="truncate font-semibold">{active?.workspaceName}</span>
        <span className="text-muted-foreground truncate text-xs">
          <span className="wordmark">juke</span> CRM
        </span>
      </div>
    </>
  );

  if (workspaces.length < 2) {
    return <div className="flex items-center gap-2 px-2 py-1.5">{label}</div>;
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            {label}
            <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" side="bottom" className="min-w-56">
            <div className="text-muted-foreground px-2 py-1.5 text-xs">
              Workspaces
            </div>
            {workspaces.map((w) => (
              <DropdownMenuItem
                key={w.workspaceId}
                disabled={isExecuting}
                onClick={() => {
                  if (w.workspaceId !== activeWorkspaceId) {
                    execute({ workspaceId: w.workspaceId });
                  }
                }}
              >
                <WorkspaceBadge name={w.workspaceName} />
                <span className="truncate">{w.workspaceName}</span>
                {w.workspaceId === activeWorkspaceId && (
                  <Check className="ml-auto size-4" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
