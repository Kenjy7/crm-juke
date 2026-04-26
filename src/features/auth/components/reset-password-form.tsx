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
import { requestResetAction } from "@/features/auth/actions";
import {
  requestResetSchema,
  type RequestResetInput,
} from "@/features/auth/schemas";

export function ResetPasswordForm() {
  const form = useForm<RequestResetInput>({
    resolver: zodResolver(requestResetSchema),
    defaultValues: { email: "" },
  });

  const { execute, isExecuting, hasSucceeded } = useAction(
    requestResetAction,
    {
      onError({ error }) {
        if (error.serverError) toast.error(error.serverError);
      },
      onSuccess() {
        toast.success("Reset link sent. Check your email.");
      },
    },
  );

  const { errors } = form.formState;

  if (hasSucceeded) {
    return (
      <p className="text-muted-foreground text-sm">
        A reset link has been sent to{" "}
        <strong>{form.getValues("email")}</strong>. Open it on this device to
        set a new password.
      </p>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit((values) => execute(values))}
      noValidate
    >
      <FieldGroup>
        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            {...form.register("email")}
          />
          <FieldDescription>
            We will send a link to reset your password.
          </FieldDescription>
          <FieldError>{errors.email?.message}</FieldError>
        </Field>

        <Button type="submit" disabled={isExecuting} className="w-full">
          {isExecuting ? "Sending…" : "Send reset link"}
        </Button>
      </FieldGroup>
    </form>
  );
}
