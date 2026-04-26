"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updateWorkspaceAction } from "@/features/settings/actions";
import {
  workspaceSettingsSchema,
  type WorkspaceSettingsValues,
} from "@/features/settings/schemas";

export function WorkspaceForm({
  defaultName,
}: {
  defaultName: string;
}) {
  const form = useForm<WorkspaceSettingsValues>({
    resolver: zodResolver(workspaceSettingsSchema),
    defaultValues: { name: defaultName },
  });

  const { execute, isExecuting } = useAction(updateWorkspaceAction, {
    onSuccess() {
      toast.success("Workspace updated");
      form.reset(form.getValues());
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const onSubmit = form.handleSubmit((values) => execute(values));
  const { errors, isDirty } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Workspace</CardTitle>
        <CardDescription>
          The display name shown across the app and in invoices.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent>
          <FieldGroup>
            <Field data-invalid={!!errors.name}>
              <FieldLabel htmlFor="name">Workspace name</FieldLabel>
              <Input id="name" {...form.register("name")} />
              <FieldError>{errors.name?.message}</FieldError>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="border-t bg-muted/30 mt-6 flex justify-end">
          <Button type="submit" disabled={!isDirty || isExecuting}>
            {isExecuting ? "Saving…" : "Save changes"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
