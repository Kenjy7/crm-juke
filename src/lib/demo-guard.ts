import "server-only";
import { ActionError } from "@/lib/safe-action";
import { DEMO_DISABLED_MESSAGE, isDemoMode } from "@/lib/demo";

/**
 * Blocks an action in the public demo: anything that would lock other
 * visitors out (password, email, members), mint credentials (API keys) or
 * make the server call out to arbitrary URLs (webhooks, calendars, mail).
 */
export function assertNotDemo(): void {
  if (isDemoMode()) throw new ActionError(DEMO_DISABLED_MESSAGE);
}
