"use client";

import { Check, Copy, ExternalLink, Trash2, UserCog } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  generateCompanyPortalAction,
  revokeCompanyPortalAction,
} from "@/features/companies/actions";

export function CompanyPortalButton({
  companyId,
  initialToken,
  baseUrl,
}: {
  companyId: string;
  initialToken: string | null;
  baseUrl: string;
}) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(initialToken);
  const [copied, setCopied] = useState(false);

  const generate = useAction(generateCompanyPortalAction, {
    onSuccess({ data }) {
      if (data?.token) setToken(data.token);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const revoke = useAction(revokeCompanyPortalAction, {
    onSuccess() {
      setToken(null);
      toast.success("Portal revoked");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const url = token ? `${baseUrl}/portal/${token}` : "";

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy — select and copy manually");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && !token) generate.execute({ id: companyId });
      }}
    >
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <UserCog className="size-4" />
            Customer portal
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Customer portal link</DialogTitle>
          <DialogDescription>
            Share this URL with the customer — they see all their quotes and
            invoices in one place. No login required.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex gap-2">
            <Input
              readOnly
              value={url}
              placeholder={generate.isExecuting ? "Generating…" : ""}
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button onClick={copy} disabled={!url} size="sm">
              {copied ? (
                <Check className="size-4" />
              ) : (
                <Copy className="size-4" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          {token && (
            <Button
              size="sm"
              variant="outline"
              render={
                <a href={url} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  Open
                </a>
              }
            />
          )}
        </div>
        <DialogFooter>
          {token && (
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-destructive"
              disabled={revoke.isExecuting}
              onClick={() => {
                if (confirm("Revoke the portal? It can't be reused.")) {
                  revoke.execute({ id: companyId });
                }
              }}
            >
              <Trash2 className="size-4" />
              Revoke
            </Button>
          )}
          <Button onClick={() => setOpen(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
