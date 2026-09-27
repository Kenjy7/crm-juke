"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  createSequenceAction,
  updateSequenceAction,
} from "@/features/sequences/actions";
import {
  type SequenceFormValues,
  sequenceFormSchema,
} from "@/features/sequences/schemas";
import type { Segment, Sequence } from "@/lib/db/schema";

const NO_SEGMENT = "none";

type Props = {
  segments: Pick<Segment, "id" | "name">[];
  children: React.ReactNode;
} & ({ mode: "create" } | { mode: "edit"; sequence: Sequence });

function buildDefaults(props: Props): SequenceFormValues {
  if (props.mode === "edit") {
    const s = props.sequence;
    return {
      name: s.name,
      description: s.description ?? "",
      segmentId: s.segmentId,
      autoEnroll: s.autoEnroll,
      enabled: s.enabled,
      stopOnReply: s.stopOnReply,
      stopOnDealWon: s.stopOnDealWon,
    };
  }
  return {
    name: "",
    description: "",
    segmentId: null,
    autoEnroll: false,
    enabled: true,
    stopOnReply: true,
    stopOnDealWon: true,
  };
}

export function SequenceFormDialog(props: Props) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const form = useForm<SequenceFormValues>({
    resolver: zodResolver(sequenceFormSchema),
    defaultValues: buildDefaults(props),
  });

  const create = useAction(createSequenceAction, {
    onSuccess({ data }) {
      toast.success("Sequence created");
      setOpen(false);
      form.reset(buildDefaults(props));
      if (data?.id) router.push(`/marketing/sequences/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateSequenceAction, {
    onSuccess() {
      toast.success("Sequence updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const { errors } = form.formState;
  const segmentId = form.watch("segmentId");
  const autoEnroll = form.watch("autoEnroll");
  const enabled = form.watch("enabled");
  const stopOnReply = form.watch("stopOnReply");
  const stopOnDealWon = form.watch("stopOnDealWon");

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.sequence.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={props.children as React.ReactElement} />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit sequence" : "New sequence"}
          </DialogTitle>
          <DialogDescription>
            A series of emails that follows up a lead by itself, and stops the
            moment it works.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="sequence-name">Name</FieldLabel>
              <Input
                id="sequence-name"
                placeholder="e.g. New lead follow-up"
                {...form.register("name")}
              />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>

            <Field>
              <FieldLabel htmlFor="sequence-description">
                Description
              </FieldLabel>
              <Textarea
                id="sequence-description"
                rows={2}
                {...form.register("description")}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="sequence-segment">Segment</FieldLabel>
              <Select
                value={segmentId ?? NO_SEGMENT}
                onValueChange={(v) =>
                  form.setValue("segmentId", v === NO_SEGMENT ? null : v, {
                    shouldDirty: true,
                  })
                }
              >
                <SelectTrigger id="sequence-segment">
                  <SelectValue>
                    {(v: string) =>
                      v === NO_SEGMENT
                        ? "None — I'll add contacts myself"
                        : (props.segments.find((s) => s.id === v)?.name ??
                          "Segment")
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_SEGMENT}>
                    None — I&apos;ll add contacts myself
                  </SelectItem>
                  {props.segments.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="space-y-3">
              <label className="flex items-start gap-2 text-sm">
                <Checkbox
                  checked={autoEnroll}
                  disabled={!segmentId}
                  onCheckedChange={(checked) =>
                    form.setValue("autoEnroll", checked === true, {
                      shouldDirty: true,
                    })
                  }
                />
                <span>
                  Enrol new segment members automatically
                  <FieldDescription>
                    Checked every five minutes. Someone who already finished
                    the sequence is never re-enrolled.
                  </FieldDescription>
                </span>
              </label>

              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={stopOnReply}
                  onCheckedChange={(checked) =>
                    form.setValue("stopOnReply", checked === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Stop when the contact replies
              </label>

              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={stopOnDealWon}
                  onCheckedChange={(checked) =>
                    form.setValue("stopOnDealWon", checked === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Stop when their deal is won
              </label>

              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={enabled}
                  onCheckedChange={(checked) =>
                    form.setValue("enabled", checked === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Active
              </label>
            </div>
          </FieldGroup>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={create.isExecuting || update.isExecuting}
            >
              {props.mode === "edit" ? "Save" : "Create sequence"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
