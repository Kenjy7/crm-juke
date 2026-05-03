"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import {
  createStageAction,
  updateStageAction,
} from "@/features/pipelines/actions";
import {
  type CreateStageValues,
  createStageSchema,
  PIPELINE_STAGE_KINDS,
  STAGE_COLORS,
  type StageColor,
  type StageKind,
} from "@/features/pipelines/schemas";
import type { PipelineStage } from "@/lib/db/schema";

type Props =
  | {
      mode: "create";
      pipelineId: string;
      nextPosition: number;
      children: React.ReactNode;
    }
  | {
      mode: "edit";
      stage: PipelineStage;
      children: React.ReactNode;
    };

const KIND_LABELS: Record<StageKind, string> = {
  open: "Open",
  won: "Won (closes deal)",
  lost: "Lost (closes deal)",
};

export function StageFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const defaultValues: CreateStageValues =
    props.mode === "edit"
      ? {
          pipelineId: props.stage.pipelineId,
          name: props.stage.name,
          kind: props.stage.kind,
          color: ((STAGE_COLORS as readonly string[]).includes(props.stage.color)
            ? props.stage.color
            : "zinc") as StageColor,
          probability: props.stage.probability,
          position: props.stage.position,
        }
      : {
          pipelineId: props.pipelineId,
          name: "",
          kind: "open",
          color: "zinc",
          probability: 50,
          position: props.nextPosition,
        };

  const form = useForm<CreateStageValues>({
    resolver: zodResolver(createStageSchema),
    defaultValues,
  });

  const create = useAction(createStageAction, {
    onSuccess() {
      toast.success("Stage added");
      setOpen(false);
      form.reset({
        ...defaultValues,
        name: "",
      });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateStageAction, {
    onSuccess() {
      toast.success("Stage updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;
  const { errors } = form.formState;
  const kind = form.watch("kind");
  const color = form.watch("color");

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.stage.id });
    } else {
      create.execute(values);
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {props.children && (
        <DialogTrigger render={props.children as React.ReactElement} />
      )}
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {props.mode === "edit" ? "Edit stage" : "New stage"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                placeholder="e.g. Demo scheduled"
                {...form.register("name")}
              />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="kind">Kind</FieldLabel>
                <Select
                  value={kind}
                  onValueChange={(v) =>
                    form.setValue("kind", v as StageKind, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PIPELINE_STAGE_KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {KIND_LABELS[k]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="color">Color</FieldLabel>
                <Select
                  value={color}
                  onValueChange={(v) =>
                    form.setValue("color", v as StageColor, {
                      shouldDirty: true,
                    })
                  }
                >
                  <SelectTrigger id="color">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAGE_COLORS.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="probability">
                  Win probability (%)
                </FieldLabel>
                <Input
                  id="probability"
                  type="number"
                  min={0}
                  max={100}
                  {...form.register("probability", { valueAsNumber: true })}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="position">Position</FieldLabel>
                <Input
                  id="position"
                  type="number"
                  min={0}
                  max={100}
                  {...form.register("position", { valueAsNumber: true })}
                />
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending
                ? "Saving…"
                : props.mode === "edit"
                  ? "Save"
                  : "Add stage"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
