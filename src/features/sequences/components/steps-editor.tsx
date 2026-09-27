"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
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
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  addStepAction,
  deleteStepAction,
  moveStepAction,
  updateStepAction,
} from "@/features/sequences/actions";
import { MERGE_FIELDS } from "@/features/campaigns/schemas";
import type { SequenceStep } from "@/lib/db/schema";

const formSchema = z.object({
  subject: z.string().trim().min(1, "Required").max(200),
  body: z.string().trim().min(1, "Required").max(20_000),
  waitDays: z.coerce.number().int().min(0).max(365),
});

type Values = z.input<typeof formSchema>;

function StepDialog({
  sequenceId,
  step,
  stepNumber,
  children,
}: {
  sequenceId: string;
  step?: SequenceStep;
  stepNumber: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const form = useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      subject: step?.subject ?? "",
      body: step?.body ?? "",
      waitDays: step?.waitDays ?? (stepNumber === 1 ? 0 : 3),
    },
  });

  const add = useAction(addStepAction, {
    onSuccess() {
      toast.success("Step added");
      setOpen(false);
      form.reset({ subject: "", body: "", waitDays: 3 });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateStepAction, {
    onSuccess() {
      toast.success("Step saved");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const { errors } = form.formState;

  const onSubmit = form.handleSubmit((values) => {
    const payload = {
      sequenceId,
      subject: values.subject,
      body: values.body,
      waitDays: Number(values.waitDays),
    };
    if (step) update.execute({ ...payload, id: step.id });
    else add.execute(payload);
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={children as React.ReactElement} />
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{step ? `Edit step ${stepNumber}` : "Add step"}</DialogTitle>
          <DialogDescription>
            Sent from your own mailbox, as a normal personal email.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.waitDays}>
              <FieldLabel htmlFor="wait-days">
                {stepNumber === 1
                  ? "Days after enrolling"
                  : "Days after the previous step"}
              </FieldLabel>
              <Input
                id="wait-days"
                type="number"
                min={0}
                max={365}
                className="w-32"
                {...form.register("waitDays")}
              />
              <FieldError>{errors.waitDays?.message}</FieldError>
            </Field>

            <Field data-invalid={!!errors.subject}>
              <FieldLabel htmlFor="step-subject">Subject</FieldLabel>
              <Input id="step-subject" {...form.register("subject")} />
              <FieldError>{errors.subject?.message}</FieldError>
            </Field>

            <Field data-invalid={!!errors.body}>
              <FieldLabel htmlFor="step-body">Email</FieldLabel>
              <Textarea
                id="step-body"
                rows={12}
                placeholder={"Hi {{first_name}},\n\n…"}
                {...form.register("body")}
              />
              <FieldError>{errors.body?.message}</FieldError>
              <FieldDescription>
                Placeholders: {MERGE_FIELDS.map((f) => `{{${f.key}}}`).join(", ")}.
              </FieldDescription>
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
            <Button
              type="submit"
              disabled={add.isExecuting || update.isExecuting}
            >
              {step ? "Save step" : "Add step"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StepsEditor({
  sequenceId,
  steps,
}: {
  sequenceId: string;
  steps: SequenceStep[];
}) {
  const move = useAction(moveStepAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteStepAction, {
    onSuccess() {
      toast.success("Step deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-medium">Steps</h2>
        <StepDialog sequenceId={sequenceId} stepNumber={steps.length + 1}>
          <Button size="sm" variant="outline">
            <Plus className="size-4" />
            Add step
          </Button>
        </StepDialog>
      </div>

      {steps.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-sm">
          No steps yet. Nobody is mailed until this sequence has at least one.
        </p>
      ) : (
        <ol className="space-y-2">
          {steps.map((step, index) => (
            <li
              key={step.id}
              className="flex items-start justify-between gap-4 rounded-lg border p-3"
            >
              <div className="min-w-0">
                <p className="text-muted-foreground text-xs">
                  Step {index + 1} ·{" "}
                  {step.waitDays === 0
                    ? index === 0
                      ? "immediately"
                      : "same day"
                    : `${step.waitDays} day${step.waitDays === 1 ? "" : "s"} later`}
                </p>
                <p className="font-medium">{step.subject}</p>
                <p className="text-muted-foreground line-clamp-2 text-sm">
                  {step.body}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move up"
                  disabled={index === 0 || move.isExecuting}
                  onClick={() => move.execute({ id: step.id, direction: "up" })}
                >
                  <ChevronUp className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Move down"
                  disabled={index === steps.length - 1 || move.isExecuting}
                  onClick={() =>
                    move.execute({ id: step.id, direction: "down" })
                  }
                >
                  <ChevronDown className="size-4" />
                </Button>
                <StepDialog
                  sequenceId={sequenceId}
                  step={step}
                  stepNumber={index + 1}
                >
                  <Button size="sm" variant="ghost">
                    Edit
                  </Button>
                </StepDialog>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  aria-label="Delete step"
                  disabled={remove.isExecuting}
                  onClick={() => {
                    if (confirm(`Delete step ${index + 1}?`)) {
                      remove.execute({ id: step.id });
                    }
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
