"use client";

import { Check, Copy, Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createApiKeyAction,
  revokeApiKeyAction,
} from "@/features/api-keys/actions";
import type { ApiKey } from "@/lib/db/schema";

export function ApiKeysManager({
  keys,
}: {
  keys: Omit<ApiKey, "keyHash">[];
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<"read" | "write">("read");
  const [revealed, setRevealed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = useAction(createApiKeyAction, {
    onSuccess({ data }) {
      if (data?.key) setRevealed(data.key);
      toast.success("Key created — copy it now, it won't be shown again");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const revoke = useAction(revokeApiKeyAction, {
    onSuccess() {
      toast.success("Key revoked");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const copy = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Could not copy — select and copy manually");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          {keys.length} {keys.length === 1 ? "key" : "keys"}
        </p>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) {
              setRevealed(null);
              setName("");
              setScope("read");
            }
          }}
        >
          <DialogTrigger
            render={
              <Button size="sm">
                <Plus className="size-4" />
                New key
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {revealed ? "Key created" : "New API key"}
              </DialogTitle>
              <DialogDescription>
                {revealed
                  ? "Copy this key now — it won't be shown again."
                  : "Bearer token for the public REST API."}
              </DialogDescription>
            </DialogHeader>

            {revealed ? (
              <div className="space-y-3">
                <div className="flex gap-2">
                  <Input readOnly value={revealed} className="font-mono text-xs" />
                  <Button onClick={copy} size="sm">
                    {copied ? (
                      <Check className="size-4" />
                    ) : (
                      <Copy className="size-4" />
                    )}
                  </Button>
                </div>
                <p className="text-muted-foreground text-xs">
                  Use as <code>Authorization: Bearer &lt;key&gt;</code> against{" "}
                  <code>/api/v1/...</code>.
                </p>
              </div>
            ) : (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="name">Name</FieldLabel>
                  <Input
                    id="name"
                    placeholder="e.g. Zapier integration"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="scope">Scope</FieldLabel>
                  <Select
                    value={scope}
                    onValueChange={(v) => setScope(v as "read" | "write")}
                  >
                    <SelectTrigger id="scope">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="read">Read-only</SelectItem>
                      <SelectItem value="write">Read &amp; write</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </FieldGroup>
            )}

            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setOpen(false)}
                disabled={create.isExecuting}
              >
                {revealed ? "Done" : "Cancel"}
              </Button>
              {!revealed && (
                <Button
                  disabled={create.isExecuting || !name.trim()}
                  onClick={() => create.execute({ name, scope })}
                >
                  Create
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {keys.length === 0 ? (
        <p className="text-muted-foreground text-sm">No API keys yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Prefix</th>
                <th className="px-3 py-2 font-medium">Scope</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Last used</th>
                <th className="px-3 py-2 font-medium" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id} className="border-border/60 border-t">
                  <td className="px-3 py-2 font-medium">{k.name}</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {k.keyPrefix}…
                  </td>
                  <td className="px-3 py-2">
                    <Badge variant="outline">{k.scope}</Badge>
                  </td>
                  <td className="px-3 py-2">
                    {k.revokedAt ? (
                      <Badge variant="secondary">Revoked</Badge>
                    ) : (
                      <Badge variant="default">Active</Badge>
                    )}
                  </td>
                  <td className="text-muted-foreground px-3 py-2 text-xs tabular-nums">
                    {k.lastUsedAt
                      ? k.lastUsedAt.toISOString().slice(0, 10)
                      : "never"}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {!k.revokedAt && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={revoke.isExecuting}
                        onClick={() => {
                          if (confirm(`Revoke "${k.name}"?`)) {
                            revoke.execute({ id: k.id });
                          }
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">REST API</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Authenticate with{" "}
            <code>Authorization: Bearer &lt;your-key&gt;</code>. Available
            endpoints:
          </p>
          <ul className="font-mono text-xs space-y-0.5">
            <li>GET /api/v1/contacts</li>
            <li>GET /api/v1/contacts/&lt;id&gt;</li>
            <li>GET /api/v1/companies</li>
            <li>GET /api/v1/companies/&lt;id&gt;</li>
            <li>GET /api/v1/deals</li>
            <li>GET /api/v1/deals/&lt;id&gt;</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
