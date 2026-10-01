"use client";

import { Plus } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  createWebhookAction,
  updateWebhookAction,
} from "@/features/webhooks/actions";
import type { WebhookEndpoint } from "@/lib/db/schema";

const EVENTS = [
  "contact.created",
  "contact.updated",
  "company.created",
  "company.updated",
  "deal.created",
  "deal.updated",
  "deal.stage_changed",
  "deal.won",
  "deal.lost",
  "invoice.created",
  "invoice.paid",
  "quote.accepted",
] as const;

type Props =
  | { mode: "create"; children: React.ReactNode }
  | {
      mode: "edit";
      endpoint: Omit<WebhookEndpoint, "secret">;
      children: React.ReactNode;
    };

export function WebhookFormDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const initial =
    props.mode === "edit"
      ? {
          url: props.endpoint.url,
          events: new Set<string>(props.endpoint.events ?? []),
          description: props.endpoint.description ?? "",
          enabled: props.endpoint.enabled,
        }
      : {
          url: "",
          events: new Set<string>(),
          description: "",
          enabled: true,
        };

  const [url, setUrl] = useState(initial.url);
  const [events, setEvents] = useState<Set<string>>(initial.events);
  const [description, setDescription] = useState(initial.description);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);

  const create = useAction(createWebhookAction, {
    onSuccess({ data }) {
      if (data?.secret) {
        setCreatedSecret(data.secret);
        toast.success("Webhook created");
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateWebhookAction, {
    onSuccess() {
      toast.success("Webhook updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const submit = () => {
    const payload = {
      url,
      events: Array.from(events) as (typeof EVENTS)[number][],
      description,
      enabled,
    };
    if (props.mode === "edit") {
      update.execute({ ...payload, id: props.endpoint.id });
    } else {
      create.execute(payload);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setCreatedSecret(null);
      }}
    >
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {createdSecret
              ? "Webhook secret"
              : props.mode === "edit"
                ? "Edit webhook"
                : "New webhook"}
          </DialogTitle>
        </DialogHeader>

        {createdSecret ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm">
              This is the signing secret for verifying webhook payloads.
              Copy it now — it won&apos;t be shown again.
            </p>
            <Input readOnly value={createdSecret} className="font-mono text-xs" />
            <p className="text-muted-foreground text-xs">
              Verify with HMAC-SHA256(timestamp + &quot;.&quot; + body) using
              this secret. Read{" "}
              <code>X-CRM-Signature: t=&lt;ts&gt;,v1=&lt;hex&gt;</code>.
            </p>
          </div>
        ) : (
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="url">URL</FieldLabel>
              <Input
                id="url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://your-app.com/webhooks/crm"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="description">Description</FieldLabel>
              <Textarea
                id="description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel>Events</FieldLabel>
              <FieldDescription>
                We POST a signed JSON payload for each subscribed event.
              </FieldDescription>
              <div className="flex flex-wrap gap-2 pt-1">
                {EVENTS.map((ev) => {
                  const checked = events.has(ev);
                  return (
                    <button
                      key={ev}
                      type="button"
                      onClick={() => {
                        const next = new Set(events);
                        if (checked) next.delete(ev);
                        else next.add(ev);
                        setEvents(next);
                      }}
                    >
                      <Badge variant={checked ? "default" : "outline"}>
                        {ev}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={enabled}
                  onCheckedChange={(v) => setEnabled(v === true)}
                />
                Enabled
              </label>
            </Field>
          </FieldGroup>
        )}

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isPending}
          >
            {createdSecret ? "Done" : "Cancel"}
          </Button>
          {!createdSecret && (
            <Button
              disabled={
                isPending || !url || events.size === 0
              }
              onClick={submit}
            >
              {props.mode === "edit" ? "Save" : "Create"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NewWebhookTrigger() {
  return (
    <WebhookFormDialog mode="create">
      <Button>
        <Plus className="size-4" />
        New webhook
      </Button>
    </WebhookFormDialog>
  );
}
