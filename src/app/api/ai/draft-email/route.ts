import { z } from "zod";
import { buildEmailContext } from "@/features/ai/email-context";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { AI_MODEL, getAnthropic } from "@/lib/ai/client";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  contactId: z.uuid().nullable().optional(),
  dealId: z.uuid().nullable().optional(),
  companyId: z.uuid().nullable().optional(),
  intent: z.string().trim().min(1).max(2000),
  tone: z.enum(["formal", "friendly", "concise"]).default("formal"),
  language: z.enum(["auto", "nl", "en"]).default("auto"),
});

const SYSTEM_PROMPT = `You are an assistant that drafts B2B sales follow-up emails for a Belgian freelance developer/agency.
Output a complete email draft in markdown. Lead with **Subject:** on its own line, blank line, then greeting, body, sign-off.
Constraints:
- Match the requested language. "auto" = follow the language of the recent activity/notes; default to English when unclear.
- Match the requested tone. Default is formal B2B Belgian style (politer than US English).
- Reference concrete facts from the context (deal stage, recent notes, company name) so the email feels personalised.
- Never invent facts. If a fact is missing, write a placeholder in [square brackets] for the user to fill.
- 4 to 8 short paragraphs maximum. No marketing fluff.
- Sign-off uses [Your name] as a placeholder.`;

export async function POST(req: Request) {
  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await req.json());
  } catch {
    return new Response("Invalid request", { status: 400 });
  }

  const client = getAnthropic();
  if (!client) {
    return new Response(
      "AI is not configured. Set ANTHROPIC_API_KEY in your environment.",
      { status: 503 },
    );
  }

  const { workspaceId, userId } = await requireWorkspace();

  // 20 drafts/hour/user. Each draft costs us a streaming Claude call —
  // without this one user could drain the workspace's AI budget.
  const limit = await checkRateLimit({
    key: `ai:draft:${userId}`,
    limit: 20,
    windowMinutes: 60,
  });
  if (!limit.ok) {
    return new Response(
      `Rate limit reached. Try again in ${limit.retryAfterSeconds}s.`,
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  const context = await withRLS(userId, (tx) =>
    buildEmailContext(tx, workspaceId, {
      contactId: parsed.contactId ?? null,
      dealId: parsed.dealId ?? null,
      companyId: parsed.companyId ?? null,
    }),
  );

  if (!context.found && !parsed.contactId && !parsed.dealId && !parsed.companyId) {
    return new Response("No context resolved for this email", { status: 400 });
  }

  const userPrompt = `Tone: ${parsed.tone}
Language: ${parsed.language}
What this email is about (user intent):
${parsed.intent}

CRM context:
${context.text || "(no context available)"}

Draft the email now.`;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const encoder = new TextEncoder();
      try {
        const messageStream = client.messages.stream({
          model: AI_MODEL,
          max_tokens: 1200,
          system: SYSTEM_PROMPT,
          messages: [{ role: "user", content: userPrompt }],
        });

        for await (const event of messageStream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
        controller.close();
      } catch (err) {
        console.error("[draft-email stream]", err);
        controller.error(err);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Accel-Buffering": "no",
    },
  });
}
