"use client";

import { ChevronsUpDown, LogOut, MessageSquare } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { ModeToggleItems } from "@/components/app/mode-toggle";
import { signOutAction } from "@/features/auth/actions";
import { FEEDBACK_URL } from "@/lib/demo";

export function UserMenu({ email }: { email: string }) {
  const { execute, isExecuting } = useAction(signOutAction);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            <div className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-medium">
              {email.slice(0, 2).toUpperCase()}
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate font-medium">{email}</span>
            </div>
            <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="right" className="min-w-56">
            <div className="px-2 py-1.5 text-sm">
              <div className="text-muted-foreground text-xs">Signed in as</div>
              <div className="truncate font-medium">{email}</div>
            </div>
            <DropdownMenuSeparator />
            <ModeToggleItems />
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => window.open(FEEDBACK_URL, "_blank", "noopener")}
            >
              <MessageSquare className="size-4" />
              Give feedback on GitHub
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => execute()} disabled={isExecuting}>
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
