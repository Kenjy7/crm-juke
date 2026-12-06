import "server-only";
import { db } from "@/lib/db";
import { demoCredentials } from "@/lib/demo";
import { getAdminSupabase } from "@/lib/supabase/admin";
import {
  DEMO_WORKSPACE_NAME,
  rebuildDemoWorkspace,
  type DemoResetReport,
} from "./rebuild";

/** Find the demo auth user, or create it. Keeps the password in sync. */
async function ensureDemoUser(
  email: string,
  password: string,
): Promise<string> {
  const admin = getAdminSupabase();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw error;
    const found = data.users.find(
      (u) => u.email?.toLowerCase() === email.toLowerCase(),
    );
    if (found) {
      const { error: updateError } = await admin.auth.admin.updateUserById(
        found.id,
        { password },
      );
      if (updateError) throw updateError;
      return found.id;
    }
    if (data.users.length < 200) break;
  }
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { workspace_name: DEMO_WORKSPACE_NAME },
  });
  if (error) throw error;
  return data.user.id;
}

/**
 * Wipe every workspace the demo user belongs to and rebuild one with fresh
 * sample data. Only ever runs in demo mode (the cron route checks this).
 */
export async function resetDemoWorkspace(): Promise<DemoResetReport> {
  const creds = demoCredentials();
  if (!creds) throw new Error("Demo mode is not configured");
  const userId = await ensureDemoUser(creds.email, creds.password);

  return db.transaction((tx) => rebuildDemoWorkspace(tx, userId));
}
