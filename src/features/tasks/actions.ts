"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { tasks } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  taskFormSchema,
  type TaskFormValues,
  toggleTaskSchema,
  updateTaskSchema,
} from "./schemas";

const orNullDate = (v: string) => (v.trim() === "" ? null : v.trim());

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
    ...relationColumns(input),
  };
}

export const createTaskAction = workspaceActionClient
  .inputSchema(taskFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(tasks)
      .values({ ...toRow(parsedInput), workspaceId: ctx.workspaceId })
      .returning({ id: tasks.id });

    if (!row) throw new ActionError("Failed to create task");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "task",
      objectId: row.id,
      metadata: { title: parsedInput.title },
    });

    revalidatePath("/tasks");
    return { id: row.id };
  });

export const updateTaskAction = workspaceActionClient
  .inputSchema(updateTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [row] = await ctx.db
      .update(tasks)
      .set(toRow(rest))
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

    revalidatePath("/tasks");
    return { id: row.id };
  });

export const toggleTaskAction = workspaceActionClient
  .inputSchema(toggleTaskSchema)
  .action(async ({ parsedInput, ctx }) => {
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
