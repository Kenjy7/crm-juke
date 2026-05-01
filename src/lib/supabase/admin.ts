import "server-only";
import { createClient as createSupabase } from "@supabase/supabase-js";
import { env } from "@/env";

// Admin client using the secret key. Bypasses RLS — only use in server
// code that has already authorised the request (e.g. workspace-scoped
// actions). Cached across HMR reloads.
const globalForSupabase = globalThis as unknown as {
  __supabaseAdmin?: ReturnType<typeof createSupabase>;
};

export function isStorageConfigured(): boolean {
  return Boolean(env.SUPABASE_SECRET_KEY);
}

export function getAdminSupabase() {
  if (!env.SUPABASE_SECRET_KEY) {
    throw new Error("SUPABASE_SECRET_KEY is not set");
  }
  globalForSupabase.__supabaseAdmin ??= createSupabase(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SECRET_KEY,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
  return globalForSupabase.__supabaseAdmin;
}

export const ATTACHMENTS_BUCKET = "attachments";
