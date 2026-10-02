import "server-only";
import { env } from "@/env";
import { ActionError } from "@/lib/safe-action";

// OpenAI is used for the record summary only; the other AI features
// (email drafts, quote subjects) still run on Anthropic via ./client.

export const OPENAI_MODEL = env.OPENAI_MODEL ?? "gpt-4.1-mini";

export class OpenAiUnavailableError extends ActionError {
  constructor() {
    super(
      "AI is not configured. Add OPENAI_API_KEY to .env.local and restart the server.",
    );
    this.name = "OpenAiUnavailableError";
  }
}

export function isOpenAiConfigured(): boolean {
  return !!env.OPENAI_API_KEY;
}

/**
 * One chat completion that must answer with a JSON object. Returns the
 * raw JSON text; the caller validates the shape.
 */
export async function completeJson(opts: {
  system: string;
  user: string;
  maxTokens: number;
  /** 0 for repeatable analysis; omit for the model default. */
  temperature?: number;
}): Promise<string> {
  if (!env.OPENAI_API_KEY) throw new OpenAiUnavailableError();

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.OPENAI_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      max_completion_tokens: opts.maxTokens,
      ...(opts.temperature !== undefined ? { temperature: opts.temperature } : {}),
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    console.error(`[openai] ${res.status} ${body}`);
    let reason = "";
    try {
      reason = (JSON.parse(body) as { error?: { message?: string } }).error?.message ?? "";
    } catch {}
    throw new ActionError(`AI request failed${reason ? `: ${reason}` : ""}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string | null } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ActionError("AI returned no usable response");
  return text;
}
