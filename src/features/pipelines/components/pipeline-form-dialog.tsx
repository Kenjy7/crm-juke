"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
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
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createPipelineAction,
  updatePipelineAction,
} from "@/features/pipelines/actions";
import {
  type CreatePipelineValues,
  createPipelineSchema,
} from "@/features/pipelines/schemas";
import type { Pipeline } from "@/lib/db/schema";

type Props =
  | { mode: "create"; children: React.ReactNode }
  | { mode: "edit"; pipeline: Pipeline; children: React.ReactNode };

export function PipelineFormDialog(props: Props) {
  const [open, setOpen] = useState(false);

  const defaultValues: CreatePipelineValues =
    props.mode === "edit"
      ? { name: props.pipeline.name, isDefault: props.pipeline.isDefault }
      : { name: "", isDefault: false };

  const form = useForm<CreatePipelineValues>({
    resolver: zodResolver(createPipelineSchema),
    defaultValues,
  });

  const create = useAction(createPipelineAction, {
    onSuccess() {
      toast.success("Pipeline created");
      setOpen(false);
      form.reset({ name: "", isDefault: false });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updatePipelineAction, {
    onSuccess() {
      toast.success("Pipeline updated");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;
  const { errors } = form.formState;
  const isDefault = form.watch("isDefault");

  const onSubmit = form.handleSubmit((values) => {
    if (props.mode === "edit") {
      update.execute({ ...values, id: props.pipeline.id });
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
            {props.mode === "edit" ? "Edit pipeline" : "New pipeline"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input
                id="name"
                placeholder="e.g. Enterprise sales"
                {...form.register("name")}
              />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>
            <Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isDefault}
                  onCheckedChange={(v) =>
                    form.setValue("isDefault", v === true, {
                      shouldDirty: true,
                    })
                  }
                />
                Make this the default pipeline
              </label>
            </Field>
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
                  : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
