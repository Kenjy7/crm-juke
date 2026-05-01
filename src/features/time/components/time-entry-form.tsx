"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { DatePicker } from "@/components/app/date-picker";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { DealCombobox } from "@/features/deals/components/deal-combobox";
import type { DealSelectOption } from "@/features/deals/queries";
import { createTimeEntryAction } from "@/features/time/actions";
import {
  type TimeEntryFormValues,
  timeEntryFormSchema,
} from "@/features/time/schemas";

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TimeEntryForm({
  deals,
  defaultDealId,
  defaultRate,
}: {
  deals: DealSelectOption[];
  defaultDealId?: string;
  defaultRate?: string;
}) {
  const form = useForm<TimeEntryFormValues>({
    resolver: zodResolver(timeEntryFormSchema),
    defaultValues: {
      dealId: defaultDealId ?? "",
      date: todayIso(),
      hours: "",
      description: "",
      hourlyRate: defaultRate ?? "",
    },
  });

  const { errors } = form.formState;
  const dealId = form.watch("dealId");
  const date = form.watch("date");

  const create = useAction(createTimeEntryAction, {
    onSuccess() {
      toast.success("Time logged");
      form.reset({
        dealId: form.getValues("dealId"),
        date: form.getValues("date"),
        hours: "",
        description: "",
        hourlyRate: form.getValues("hourlyRate"),
      });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    create.execute(values);
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Log time</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-12">
          <Field className="md:col-span-3" data-invalid={!!errors.dealId}>
            <FieldLabel>Deal *</FieldLabel>
            <DealCombobox
              deals={deals}
              value={dealId || null}
              onChange={(v) =>
                form.setValue("dealId", v ?? "", { shouldValidate: true })
              }
            />
            <FieldError>{errors.dealId?.message}</FieldError>
          </Field>
          <Field className="md:col-span-2" data-invalid={!!errors.date}>
            <FieldLabel>Date *</FieldLabel>
            <DatePicker
              value={date}
              onChange={(v) =>
                form.setValue("date", v, { shouldValidate: true })
              }
            />
          </Field>
          <Field className="md:col-span-1" data-invalid={!!errors.hours}>
            <FieldLabel>Hours *</FieldLabel>
            <Input
              inputMode="decimal"
              placeholder="1.5"
              {...form.register("hours")}
            />
            <FieldError>{errors.hours?.message}</FieldError>
          </Field>
          <Field className="md:col-span-2" data-invalid={!!errors.hourlyRate}>
            <FieldLabel>Rate</FieldLabel>
            <Input
              inputMode="decimal"
              placeholder="75.00"
              {...form.register("hourlyRate")}
            />
            <FieldDescription>per hour</FieldDescription>
          </Field>
          <Field className="md:col-span-3" data-invalid={!!errors.description}>
            <FieldLabel>Description *</FieldLabel>
            <Input
              placeholder="What did you work on?"
              {...form.register("description")}
            />
            <FieldError>{errors.description?.message}</FieldError>
          </Field>
          <div className="flex items-end md:col-span-1">
            <Button
              type="submit"
              disabled={create.isExecuting}
              className="w-full"
            >
              <Plus className="size-4" />
              Log
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
