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
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { changePasswordAction } from "@/features/settings/actions";
import {
  changePasswordSchema,
  type ChangePasswordValues,
} from "@/features/settings/schemas";

export function PasswordForm() {
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { password: "" },
  });

  const { execute, isExecuting } = useAction(changePasswordAction, {
    onSuccess() {
      toast.success("Password updated");
      form.reset({ password: "" });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const onSubmit = form.handleSubmit((values) => execute(values));
  const { errors } = form.formState;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password</CardTitle>
        <CardDescription>Set a new password for sign-in.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent>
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
          </FieldGroup>
        </CardContent>
        <CardFooter className="border-t bg-muted/30 mt-6 flex justify-end">
          <Button type="submit" disabled={isExecuting}>
            {isExecuting ? "Updating…" : "Update password"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
