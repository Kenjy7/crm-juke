"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { signInAction } from "@/features/auth/actions";
import { signInSchema, type SignInInput } from "@/features/auth/schemas";
import type { DemoCredentials } from "@/lib/demo";

export function SignInForm({ demo }: { demo?: DemoCredentials | null }) {
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });

  const { execute, isExecuting } = useAction(signInAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const { errors } = form.formState;

  return (
    <div className="space-y-4">
      {demo && (
        <div className="bg-muted/50 space-y-3 rounded-lg border p-4 text-sm">
          <p className="font-medium">Try the live demo</p>
          <p className="text-muted-foreground">
            A shared demo workspace with sample data. It resets every night, so
            feel free to click around.
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">Email</dt>
            <dd className="font-mono">{demo.email}</dd>
            <dt className="text-muted-foreground">Password</dt>
            <dd className="font-mono">{demo.password}</dd>
          </dl>
          <Button
            type="button"
            className="w-full"
            disabled={isExecuting}
            onClick={() => execute(demo)}
          >
            {isExecuting ? "Signing in…" : "Sign in as demo user"}
          </Button>
        </div>
      )}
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
            <FieldError>{errors.email?.message}</FieldError>
          </Field>

          <Field data-invalid={!!errors.password}>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              {...form.register("password")}
            />
            <FieldError>{errors.password?.message}</FieldError>
          </Field>

          <Button type="submit" disabled={isExecuting} className="w-full">
            {isExecuting ? "Signing in…" : "Sign in"}
          </Button>
        </FieldGroup>
      </form>
    </div>
  );
}
