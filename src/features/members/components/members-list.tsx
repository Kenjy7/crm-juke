import { Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { WorkspaceMemberRow } from "@/features/members/queries";
import { formatDateString } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROLE_STYLES: Record<
  WorkspaceMemberRow["role"],
  { label: string; className: string }
> = {
  owner: {
    label: "Owner",
    className:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300",
  },
  admin: {
    label: "Admin",
    className:
      "bg-blue-100 text-blue-800 dark:bg-blue-950/40 dark:text-blue-300",
  },
  member: {
    label: "Member",
    className:
      "bg-zinc-100 text-zinc-700 dark:bg-zinc-900/40 dark:text-zinc-300",
  },
  viewer: {
    label: "Viewer (read-only)",
    className:
      "bg-violet-100 text-violet-800 dark:bg-violet-950/40 dark:text-violet-300",
  },
};

export function MembersList({
  members,
  currentUserId,
}: {
  members: WorkspaceMemberRow[];
  currentUserId: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="size-4" />
          Members
        </CardTitle>
        <CardDescription>
          {members.length} {members.length === 1 ? "member" : "members"} in this
          workspace.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {members.length === 0 ? (
          <p className="text-muted-foreground text-sm">No members yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="text-right">Joined</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((m) => {
                const role = ROLE_STYLES[m.role];
                const isYou = m.userId === currentUserId;
                const joinedIso = m.joinedAt.toISOString().slice(0, 10);
                return (
                  <TableRow key={m.userId}>
                    <TableCell className="font-medium">
                      {m.email}
                      {isYou && (
                        <span className="text-muted-foreground ml-2 text-xs">
                          (you)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
                          role.className,
                        )}
                      >
                        {role.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right text-sm">
                      {formatDateString(joinedIso) ?? "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
