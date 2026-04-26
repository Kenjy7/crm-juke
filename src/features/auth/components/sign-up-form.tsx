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
import { signUpAction } from "@/features/auth/actions";
import { signUpSchema, type SignUpInput } from "@/features/auth/schemas";

export function SignUpForm() {
  const form = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: "", password: "", workspaceName: "" },
  });

  const { execute, isExecuting } = useAction(signUpAction, {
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
        <Field data-invalid={!!errors.workspaceName}>
          <FieldLabel htmlFor="workspaceName">Workspace name</FieldLabel>
          <Input
            id="workspaceName"
            autoComplete="organization"
            placeholder="My company"
            {...form.register("workspaceName")}
          />
          <FieldDescription>
            You can change this later in workspace settings.
          </FieldDescription>
          <FieldError>{errors.workspaceName?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            {...form.register("email")}
          />
          <FieldError>{errors.email?.message}</FieldError>
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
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
          {isExecuting ? "Creating account…" : "Create account"}
        </Button>
      </FieldGroup>
    </form>
  );
}
