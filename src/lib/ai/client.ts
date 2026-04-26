import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/env";
import { ActionError } from "@/lib/safe-action";

let _client: Anthropic | null = null;

export function getAnthropic(): Anthropic | null {
  if (!env.ANTHROPIC_API_KEY) return null;
  if (!_client) {
    _client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  }
  return _client;
}

export const AI_MODEL = "claude-sonnet-4-6";

export class AiUnavailableError extends ActionError {
  constructor() {
    super(
      "AI is not configured. Add ANTHROPIC_API_KEY to .env.local and restart the server.",
    );
    this.name = "AiUnavailableError";
  }
}

export function isAiConfigured(): boolean {
  return !!env.ANTHROPIC_API_KEY;
}
