"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { actionClient, ActionError } from "@/lib/safe-action";
import { createClient } from "@/lib/supabase/server";
import {
  requestResetSchema,
  signInSchema,
  signUpSchema,
  updatePasswordSchema,
} from "./schemas";
import { assertNotDemo } from "@/lib/demo-guard";

export const signUpAction = actionClient
  .inputSchema(signUpSchema)
  .action(async ({ parsedInput }) => {
    assertNotDemo();
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email: parsedInput.email,
      password: parsedInput.password,
      options: {
        data: { workspace_name: parsedInput.workspaceName },
        emailRedirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/callback`,
      },
    });
    if (error) throw new ActionError(error.message);
    revalidatePath("/", "layout");
    redirect("/");
  });

export const signInAction = actionClient
  .inputSchema(signInSchema)
  .action(async ({ parsedInput }) => {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(parsedInput);
    if (error) throw new ActionError(error.message);
    revalidatePath("/", "layout");
    redirect("/");
  });

export const signOutAction = actionClient.action(async () => {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
});

export const requestResetAction = actionClient
  .inputSchema(requestResetSchema)
  .action(async ({ parsedInput }) => {
    assertNotDemo();
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(
      parsedInput.email,
      {
        redirectTo: `${env.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/update-password`,
      },
    );
    if (error) throw new ActionError(error.message);
    return { ok: true };
  });

export const updatePasswordAction = actionClient
  .inputSchema(updatePasswordSchema)
  .action(async ({ parsedInput }) => {
    assertNotDemo();
    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password: parsedInput.password,
    });
    if (error) throw new ActionError(error.message);
    revalidatePath("/", "layout");
    redirect("/");
  });
