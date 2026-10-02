// Tasks outside mail (phase 5): when they appear and what their outcome
// does to the sequence. Pure: no server-only import, so the tests can
// load it.

import { addWorkdays, brusselsParts } from "./calendar";

export const TASK_TYPES = ["call", "linkedin", "recontact", "review"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  call: "Call",
  linkedin: "LinkedIn",
  recontact: "Get back to them",
  review: "Review",
};

export const TASK_OUTCOMES = [
  "reached",
  "not_reached",
  "voicemail",
  "interested",
  "not_interested",
] as const;
export type TaskOutcome = (typeof TASK_OUTCOMES)[number];

export const TASK_OUTCOME_LABELS: Record<TaskOutcome, string> = {
  reached: "Reached",
  not_reached: "Not reached",
  voicemail: "Voicemail",
  interested: "Interested",
  not_interested: "Not interested",
};

/** Call when there's a number to call; otherwise try LinkedIn. */
export function taskTypeAfterSecondMail(hasPhone: boolean): TaskType {
  return hasPhone ? "call" : "linkedin";
}

/** A date instant as the Brussels calendar date a `date` column wants. */
export function brusselsDateString(at: Date) {
  const p = brusselsParts(at);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The second mail went out: pick up the phone 2 workdays later. */
export function callTaskDueDate(sentAt: Date) {
  return brusselsDateString(addWorkdays(sentAt, 2));
}

/**
 * What an outcome means for the sequence: "interested" counts as an
 * answer, "not_interested" closes it, the rest only logs the attempt and
 * the follow-ups keep running.
 */
export function outcomeEffect(outcome: TaskOutcome): "answered" | "stopped" | null {
  if (outcome === "interested") return "answered";
  if (outcome === "not_interested") return "stopped";
  return null;
}

/** Ticking off a call or LinkedIn task asks how it went; the rest doesn't. */
export const needsOutcome = (type: TaskType) => type === "call" || type === "linkedin";

/** "Offerte verstuurd" (or any quote stage): follow the quote up. */
export const isQuoteStage = (stageName: string) => /offerte|quote|proposal/i.test(stageName);

/** The quote went out: chase it 5 workdays later. */
export function quoteFollowUpDueDate(sentAt: Date) {
  return brusselsDateString(addWorkdays(sentAt, 5));
}
