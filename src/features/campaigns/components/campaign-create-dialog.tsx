"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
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
import {
  Field,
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
import { createCampaignAction } from "@/features/campaigns/actions";
import type { Segment } from "@/lib/db/schema";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  subject: z.string().trim().min(1, "Required").max(200),
  segmentId: z.string(),
});

type Values = z.infer<typeof schema>;

const EVERYONE = "everyone";

export function CampaignCreateDialog({
  segments,
  children,
}: {
  segments: Pick<Segment, "id" | "name">[];
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", subject: "", segmentId: EVERYONE },
  });

  const create = useAction(createCampaignAction, {
    onSuccess({ data }) {
      setOpen(false);
      form.reset();
      if (data?.id) router.push(`/marketing/campaigns/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const segmentId = form.watch("segmentId");
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) =>
    create.execute({
      name: values.name,
      subject: values.subject,
      segmentId: values.segmentId === EVERYONE ? null : values.segmentId,
    }),
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New campaign</DialogTitle>
          <DialogDescription>
            Pick who it goes to — you write the email on the next screen.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="campaign-name">Internal name</FieldLabel>
              <Input
                id="campaign-name"
                placeholder="e.g. Newsletter — March"
                {...form.register("name")}
              />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>

            <Field data-invalid={!!errors.subject}>
              <FieldLabel htmlFor="campaign-subject">Subject</FieldLabel>
              <Input
                id="campaign-subject"
                placeholder="What the recipient sees"
                {...form.register("subject")}
              />
              <FieldError>{errors.subject?.message}</FieldError>
            </Field>

            <Field>
              <FieldLabel htmlFor="campaign-segment">Audience</FieldLabel>
              <Select
                value={segmentId}
                onValueChange={(v) =>
                  form.setValue("segmentId", v ?? EVERYONE, { shouldDirty: true })
                }
              >
                <SelectTrigger id="campaign-segment">
                  <SelectValue>
                    {(v: string) =>
                      v === EVERYONE
                        ? "Everyone I may email"
                        : (segments.find((s) => s.id === v)?.name ?? "Segment")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EVERYONE}>
                    Everyone I may email
                  </SelectItem>
                  {segments.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={create.isExecuting}>
              Create campaign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
