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
import { updateEmailAction } from "@/features/settings/actions";
import {
  updateEmailSchema,
  type UpdateEmailValues,
} from "@/features/settings/schemas";

export function EmailForm({
  currentEmail,
}: {
  currentEmail: string;
}) {
  const form = useForm<UpdateEmailValues>({
    resolver: zodResolver(updateEmailSchema),
    defaultValues: { email: currentEmail },
  });

  const { execute, isExecuting } = useAction(updateEmailAction, {
    onSuccess() {
      toast.success(
        "Confirmation sent. Open the link in the new mailbox to switch.",
      );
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
        <CardTitle>Email address</CardTitle>
        <CardDescription>
          Used for sign-in and password recovery.
        </CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent>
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
                Changing this requires confirmation from the new address
                before it takes effect.
              </FieldDescription>
              <FieldError>{errors.email?.message}</FieldError>
            </Field>
          </FieldGroup>
        </CardContent>
        <CardFooter className="border-t bg-muted/30 mt-6 flex justify-end">
          <Button type="submit" disabled={!isDirty || isExecuting}>
            {isExecuting ? "Sending…" : "Update email"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
