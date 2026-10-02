import "server-only";
import { eq } from "drizzle-orm";
import { completeJson } from "@/lib/ai/openai";
import type { Db, Tx } from "@/lib/db";
import { outreach, type Outreach, type Prospect } from "@/lib/db/schema";
import { ANALYSIS_SYSTEM, leadFacts, SECTOR_ANGLES } from "./prompts";
import { analysisSchema, MIN_SCORE_TO_MAIL, type Enrichment } from "./schemas";

export class AnalysisFormatError extends Error {
  constructor() {
    super("The AI answered in an unexpected format. Try again.");
    this.name = "AnalysisFormatError";
  }
}

/**
 * The AI picks the strongest pain points and scores the fit, and the
 * result is stored on the outreach. Used from the button and by the warm
 * check for the warmest prospects.
 */
export async function analyzeOutreach(db: Db | Tx, p: Prospect, o: Outreach) {
  const raw = await completeJson({
    system: ANALYSIS_SYSTEM,
    user: `Gegevens:\n${JSON.stringify(leadFacts(p, o.enrichment as Enrichment), null, 2)}`,
    maxTokens: 1200,
    temperature: 0,
  });
  let analysis;
  try {
    analysis = analysisSchema.parse(JSON.parse(raw));
  } catch {
    throw new AnalysisFormatError();
  }
  const fit = analysis.score >= MIN_SCORE_TO_MAIL;

  await db
    .update(outreach)
    .set({
      analysis,
      score: analysis.score,
      sector: analysis.sector,
      analyzedAt: new Date(),
      // A first-mail draft waits for the analysis; after sending, a
      // re-analysis only refreshes the facts.
      ...(o.firstSentAt
        ? {}
        : {
            status: fit ? o.status : "skipped",
            salutation: SECTOR_ANGLES[analysis.sector].salutation,
          }),
    })
    .where(eq(outreach.id, o.id));
  return { analysis, fit };
}
