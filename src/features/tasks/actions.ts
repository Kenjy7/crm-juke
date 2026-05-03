"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { tasks } from "@/lib/db/schema";
import { createNotification } from "@/lib/notifications";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  taskFormSchema,
  type TaskFormValues,
  toggleTaskSchema,
  updateTaskSchema,
} from "./schemas";
import { orNullDate } from "@/lib/form-helpers";

function relationColumns(input: {
  relatedType: TaskFormValues["relatedType"];
  relatedId: string;
}) {
  return {
    contactId: input.relatedType === "contact" ? input.relatedId : null,
    companyId: input.relatedType === "company" ? input.relatedId : null,
    dealId: input.relatedType === "deal" ? input.relatedId : null,
  };
}

function toRow(input: TaskFormValues) {
  return {
    title: input.title.trim(),
    description: input.description.trim() === "" ? null : input.description.trim(),
    dueDate: orNullDate(input.dueDate),
    assigneeId: input.assigneeId.trim() === "" ? null : input.assigneeId.trim(),
    recurrence: input.recurrence,
    recurrenceUntil:
      input.recurrence === "none" ? null : orNullDate(input.recurrenceUntil),
    ...relationColumns(input),
  };
}

function nextDueDate(
  current: string,
  recurrence: "none" | "daily" | "weekly" | "monthly",
): string | null {
  if (recurrence === "none") return null;
  const d = new Date(current + "T00:00:00");
  if (recurrence === "daily") d.setDate(d.getDate() + 1);
  else if (recurrence === "weekly") d.setDate(d.getDate() + 7);
  else if (recurrence === "monthly") d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const createTaskAction = workspaceActionClient
  .inputSchema(taskFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = toRow(parsedInput);
    const [inserted] = await ctx.db
      .insert(tasks)
      .values({ ...row, workspaceId: ctx.workspaceId })
      .returning({ id: tasks.id });

    if (!inserted) throw new ActionError("Failed to create task");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "task",
      objectId: inserted.id,
      metadata: { title: parsedInput.title },
    });

    if (row.assigneeId) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "assigned",
        objectType: "task",
        objectId: inserted.id,
        metadata: { title: parsedInput.title, assigneeId: row.assigneeId },
      });

      // Don't notify yourself.
      if (row.assigneeId !== ctx.userId) {
        await createNotification(ctx.db, {
          workspaceId: ctx.workspaceId,
          userId: row.assigneeId,
          type: "task_assigned",
          title: `New task: ${parsedInput.title}`,
          body: parsedInput.dueDate
            ? `Due ${parsedInput.dueDate}`
            : null,
          link: "/tasks",
        });
      }
    }

    revalidatePath("/tasks");
    return { id: inserted.id };
  });

export const updateTaskAction = workspaceActionClient
  .inputSchema(updateTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [existing] = await ctx.db
      .select({ assigneeId: tasks.assigneeId })
      .from(tasks)
      .where(and(eq(tasks.id, id), eq(tasks.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!existing) throw new ActionError("Task not found");

    const newRow = toRow(rest);
    const [row] = await ctx.db
      .update(tasks)
      .set(newRow)
      .where(
        and(
          eq(tasks.id, id),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: tasks.id });

    if (!row) throw new ActionError("Task not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "task",
      objectId: row.id,
      metadata: { title: rest.title },
    });

    if (newRow.assigneeId !== existing.assigneeId) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "assigned",
        objectType: "task",
        objectId: row.id,
        metadata: {
          title: rest.title,
          from: existing.assigneeId,
          to: newRow.assigneeId,
        },
      });

      if (newRow.assigneeId && newRow.assigneeId !== ctx.userId) {
        await createNotification(ctx.db, {
          workspaceId: ctx.workspaceId,
          userId: newRow.assigneeId,
          type: "task_assigned",
          title: `Assigned to you: ${rest.title}`,
          body: rest.dueDate ? `Due ${rest.dueDate}` : null,
          link: "/tasks",
        });
      }
    }

    revalidatePath("/tasks");
    return { id: row.id };
  });

export const toggleTaskAction = workspaceActionClient
  .inputSchema(toggleTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select()
      .from(tasks)
      .where(
        and(
          eq(tasks.id, parsedInput.id),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Task not found");

    const [row] = await ctx.db
      .update(tasks)
      .set({
        completed: parsedInput.completed,
        completedAt: parsedInput.completed ? new Date() : null,
      })
      .where(
        and(
          eq(tasks.id, parsedInput.id),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: tasks.id, title: tasks.title });

    if (!row) throw new ActionError("Task not found");

    if (parsedInput.completed) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "completed",
        objectType: "task",
        objectId: row.id,
        metadata: { title: row.title },
      });

      // Spawn the next occurrence of a recurring task.
      if (
        existing.recurrence !== "none" &&
        existing.dueDate &&
        (!existing.recurrenceUntil ||
          existing.recurrenceUntil >= existing.dueDate)
      ) {
        const next = nextDueDate(existing.dueDate, existing.recurrence);
        if (
          next &&
          (!existing.recurrenceUntil || next <= existing.recurrenceUntil)
        ) {
          await ctx.db.insert(tasks).values({
            workspaceId: existing.workspaceId,
            title: existing.title,
            description: existing.description,
            dueDate: next,
            contactId: existing.contactId,
            companyId: existing.companyId,
            dealId: existing.dealId,
            assigneeId: existing.assigneeId,
            recurrence: existing.recurrence,
            recurrenceUntil: existing.recurrenceUntil,
          });
        }
      }
    }

    revalidatePath("/tasks");
    return { id: row.id, completed: parsedInput.completed };
  });

export const deleteTaskAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(tasks)
      .where(
        and(
          eq(tasks.id, parsedInput.id),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: tasks.id, title: tasks.title });

    if (!row) throw new ActionError("Task not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "task",
      objectId: row.id,
      metadata: { title: row.title },
    });

    revalidatePath("/tasks");
    return { id: row.id };
  });
