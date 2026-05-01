"use client";

import { Check, Copy, Eye, Link as LinkIcon, Trash2 } from "lucide-react";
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
  generateQuoteShareLinkAction,
  revokeQuoteShareLinkAction,
} from "@/features/quotes/actions";
import { formatDateString } from "@/lib/format";

export function QuoteShareButton({
  quoteId,
  initialToken,
  publicViewedAt,
  baseUrl,
}: {
  quoteId: string;
  initialToken: string | null;
  publicViewedAt: Date | null;
  baseUrl: string;
}) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState<string | null>(initialToken);
  const [copied, setCopied] = useState(false);

  const generate = useAction(generateQuoteShareLinkAction, {
    onSuccess({ data }) {
      if (data?.token) {
        setToken(data.token);
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const revoke = useAction(revokeQuoteShareLinkAction, {
    onSuccess() {
      setToken(null);
      toast.success("Link revoked");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const url = token ? `${baseUrl}/q/${token}` : "";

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
        if (o && !token) generate.execute({ id: quoteId });
      }}
    >
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <LinkIcon className="size-4" />
            Share link
            {publicViewedAt && (
              <Eye className="text-emerald-600 dark:text-emerald-400 size-3.5" />
            )}
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share quote</DialogTitle>
          <DialogDescription>
            Anyone with this link can view, accept, or decline this quote — no
            login required.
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

          {publicViewedAt ? (
            <p className="text-emerald-700 dark:text-emerald-400 text-xs">
              Recipient viewed this quote on{" "}
              {formatDateString(publicViewedAt.toISOString().slice(0, 10))}.
            </p>
          ) : (
            token && (
              <p className="text-muted-foreground text-xs">
                Not yet opened by the recipient.
              </p>
            )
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
                if (confirm("Revoke this link? It can't be reused.")) {
                  revoke.execute({ id: quoteId });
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
