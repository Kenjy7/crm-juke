import { env } from "@/env";

// Public demo mode. The demo runs on its own Supabase project with a shared
// demo account and nightly-reset sample data, and without any integration
// keys (no mail, AI, payments or lead APIs), so nothing leaves the demo.

export const GITHUB_URL = "https://github.com/Kenjy7/crm-juke";
export const FEEDBACK_URL = `${GITHUB_URL}/issues/new`;

export function isDemoMode(): boolean {
  return env.NEXT_PUBLIC_DEMO_MODE === "true";
}

export interface DemoCredentials {
  email: string;
  password: string;
}

export function demoCredentials(): DemoCredentials | null {
  if (!isDemoMode()) return null;
  const email = env.NEXT_PUBLIC_DEMO_EMAIL;
  const password = env.NEXT_PUBLIC_DEMO_PASSWORD;
  return email && password ? { email, password } : null;
}

export const DEMO_DISABLED_MESSAGE =
  "This is disabled in the public demo. Self-host the CRM to use it.";
