"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { updatePasswordAction } from "@/features/auth/actions";
import {
  updatePasswordSchema,
  type UpdatePasswordInput,
} from "@/features/auth/schemas";

export function UpdatePasswordForm() {
  const form = useForm<UpdatePasswordInput>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "" },
  });

  const { execute, isExecuting } = useAction(updatePasswordAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const { errors } = form.formState;

  return (
    <form
      onSubmit={form.handleSubmit((values) => execute(values))}
      noValidate
    >
      <FieldGroup>
        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">New password</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            {...form.register("password")}
          />
          <FieldDescription>At least 8 characters.</FieldDescription>
          <FieldError>{errors.password?.message}</FieldError>
        </Field>

        <Button type="submit" disabled={isExecuting} className="w-full">
          {isExecuting ? "Saving…" : "Save password"}
        </Button>
      </FieldGroup>
    </form>
  );
}
