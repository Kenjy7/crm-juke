import { z } from "zod";

const optionalUuid = z
  .string()
  .refine(
    (v) => v === "" || z.uuid().safeParse(v).success,
    "Invalid",
  );

export const TASK_RELATED_TYPES = ["contact", "company", "deal"] as const;
export type TaskRelatedType = (typeof TASK_RELATED_TYPES)[number];

export const TASK_RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number];

const dateString = z
  .string()
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Invalid date",
  );

export const taskFormSchema = z
  .object({
    title: z.string().trim().min(1, "Required").max(200),
    description: z.string().trim().max(2000),
    dueDate: dateString,
    assigneeId: optionalUuid,
    recurrence: z.enum(TASK_RECURRENCES),
    recurrenceUntil: dateString,
    relatedType: z.enum(TASK_RELATED_TYPES),
    relatedId: optionalUuid,
  })
  .refine(
    (data) => data.relatedId !== "",
    {
      message: "Pick a related contact, company, or deal",
      path: ["relatedId"],
    },
  )
  .refine((data) => data.recurrence === "none" || data.dueDate !== "", {
    message: "A due date is required for recurring tasks",
    path: ["dueDate"],
  })
  .refine(
    (data) =>
      data.recurrence === "none" ||
      data.recurrenceUntil === "" ||
      data.dueDate === "" ||
      data.recurrenceUntil >= data.dueDate,
    {
      message: "Until date must be after the due date",
      path: ["recurrenceUntil"],
    },
  );

export type TaskFormValues = z.output<typeof taskFormSchema>;

export const updateTaskSchema = z
  .object({
    id: z.uuid(),
    title: z.string().trim().min(1, "Required").max(200),
    description: z.string().trim().max(2000),
    dueDate: dateString,
    assigneeId: optionalUuid,
    recurrence: z.enum(TASK_RECURRENCES),
    recurrenceUntil: dateString,
    relatedType: z.enum(TASK_RELATED_TYPES),
    relatedId: optionalUuid,
  })
  .refine((data) => data.relatedId !== "", {
    message: "Pick a related contact, company, or deal",
    path: ["relatedId"],
  })
  .refine((data) => data.recurrence === "none" || data.dueDate !== "", {
    message: "A due date is required for recurring tasks",
    path: ["dueDate"],
  })
  .refine(
    (data) =>
      data.recurrence === "none" ||
      data.recurrenceUntil === "" ||
      data.dueDate === "" ||
      data.recurrenceUntil >= data.dueDate,
    {
      message: "Until date must be after the due date",
      path: ["recurrenceUntil"],
    },
  );

export const toggleTaskSchema = z.object({
  id: z.uuid(),
  completed: z.boolean(),
});

export const idSchema = z.object({ id: z.uuid() });
