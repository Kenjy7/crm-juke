"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Send } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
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
import { Textarea } from "@/components/ui/textarea";
import {
  sendTestAction,
  updateCampaignAction,
} from "@/features/campaigns/actions";
import {
  MERGE_FIELDS,
  type CampaignFormValues,
  campaignFormSchema,
} from "@/features/campaigns/schemas";
import type { Campaign, Segment } from "@/lib/db/schema";

const EVERYONE = "everyone";

export function CampaignEditor({
  campaign,
  segments,
  readOnly,
}: {
  campaign: Campaign;
  segments: Pick<Segment, "id" | "name">[];
  readOnly: boolean;
}) {
  const [testTo, setTestTo] = useState("");

  const form = useForm<CampaignFormValues>({
    resolver: zodResolver(campaignFormSchema),
    defaultValues: {
      name: campaign.name,
      subject: campaign.subject,
      body: campaign.body,
      segmentId: campaign.segmentId,
      trackOpens: campaign.trackOpens,
      trackClicks: campaign.trackClicks,
    },
  });

  const update = useAction(updateCampaignAction, {
    onSuccess() {
      toast.success("Campaign saved");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const test = useAction(sendTestAction, {
    onSuccess() {
      toast.success("Test sent");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const { errors } = form.formState;
  const segmentId = form.watch("segmentId") ?? EVERYONE;
  const trackOpens = form.watch("trackOpens");
  const trackClicks = form.watch("trackClicks");

  const onSubmit = form.handleSubmit((values) =>
    update.execute({ ...values, id: campaign.id }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <FieldGroup>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={!!errors.name}>
            <FieldLabel htmlFor="name">Internal name</FieldLabel>
            <Input id="name" disabled={readOnly} {...form.register("name")} />
            <FieldError>{errors.name?.message}</FieldError>
          </Field>

          <Field>
            <FieldLabel htmlFor="segment">Audience</FieldLabel>
            <Select
              value={segmentId === null ? EVERYONE : segmentId}
              onValueChange={(v) =>
                form.setValue("segmentId", v === EVERYONE ? null : v, {
                  shouldDirty: true,
                })
              }
              disabled={readOnly}
            >
              <SelectTrigger id="segment">
                <SelectValue>
                  {(v: string) =>
                    v === EVERYONE
                      ? "Everyone I may email"
                      : (segments.find((s) => s.id === v)?.name ?? "Segment")
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={EVERYONE}>Everyone I may email</SelectItem>
                {segments.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              The list is frozen the moment you queue the campaign.
            </FieldDescription>
          </Field>
        </div>

        <Field data-invalid={!!errors.subject}>
          <FieldLabel htmlFor="subject">Subject</FieldLabel>
          <Input
            id="subject"
            disabled={readOnly}
            {...form.register("subject")}
          />
          <FieldError>{errors.subject?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.body}>
          <FieldLabel htmlFor="body">Email</FieldLabel>
          <Textarea
            id="body"
            rows={16}
            disabled={readOnly}
            placeholder={"Hi {{first_name}},\n\n…"}
            {...form.register("body")}
          />
          <FieldError>{errors.body?.message}</FieldError>
          <FieldDescription>
            Plain text — blank lines become paragraphs and links become
            clickable. Placeholders:{" "}
            {MERGE_FIELDS.map((f) => `{{${f.key}}}`).join(", ")}. An
            unsubscribe link is added automatically.
          </FieldDescription>
        </Field>

        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={trackOpens}
              disabled={readOnly}
              onCheckedChange={(checked) =>
                form.setValue("trackOpens", checked === true, {
                  shouldDirty: true,
                })
              }
            />
            Track opens
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={trackClicks}
              disabled={readOnly}
              onCheckedChange={(checked) =>
                form.setValue("trackClicks", checked === true, {
                  shouldDirty: true,
                })
              }
            />
            Track clicks
          </label>
        </div>
      </FieldGroup>

      {!readOnly && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex items-end gap-2">
            <Field className="w-64">
              <FieldLabel htmlFor="test-to">Send a test to</FieldLabel>
              <Input
                id="test-to"
                type="email"
                placeholder="you@example.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
            </Field>
            <Button
              type="button"
              variant="outline"
              disabled={test.isExecuting || testTo.trim() === ""}
              onClick={() => test.execute({ id: campaign.id, to: testTo.trim() })}
            >
              <Send className="size-4" />
              Send test
            </Button>
          </div>

          <Button type="submit" disabled={update.isExecuting}>
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}
