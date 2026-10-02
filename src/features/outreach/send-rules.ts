// The checks every outreach mail passes right before it goes out. Pure: the
// send job gathers the facts, this decides. No server-only import, so the
// tests can load it.

export type SendFacts = {
  /**
   * "sequence": a cold first mail or follow-up — every check applies.
   * "reply": an approved answer to someone who wrote back — only the
   * opt-out, bounce and exclusion checks apply; the daily limit and the
   * sequence checks are for cold mail.
   */
  kind: "sequence" | "reply";
  /** The lead asked not to be mailed (unsubscribe link or marked by hand). */
  optedOut: boolean;
  /** Mail to this address bounced before. */
  bounced: boolean;
  /** The lead or its company is already a customer. */
  isCustomer: boolean;
  /** The address or its domain is on the exclusion list. */
  excluded: boolean;
  sequenceStatus: string;
  /** Something came in from this lead since the previous mail. */
  repliedSinceLastMail: boolean;
  sentToday: number;
  dailyLimit: number;
  /** The address already sits in another outreach that was mailed or is live. */
  inOtherSequence: boolean;
};

export type SendCheck =
  | "opted_out"
  | "bounced"
  | "customer"
  | "excluded"
  | "sequence_not_active"
  | "replied"
  | "daily_limit"
  | "other_sequence";

export const SEND_CHECK_LABELS: Record<SendCheck, string> = {
  opted_out: "They asked not to be mailed anymore.",
  bounced: "Mail to this address bounced before.",
  customer: "They are already a customer.",
  excluded: "The address or its domain is on the exclusion list.",
  sequence_not_active: "The sequence is no longer active.",
  replied: "They wrote back since the previous mail.",
  daily_limit: "Daily send limit reached.",
  other_sequence: "This address is already in another outreach sequence.",
};

export type SendDecision =
  | { action: "send" }
  // Not now, but the mail stays in the queue (the daily limit resets).
  | { action: "wait"; check: SendCheck }
  // Never: the mail is taken out of the queue and the reason logged.
  | { action: "block"; check: SendCheck };

/** The six checks, in the order of the spec. The first failure decides. */
export function decideSend(f: SendFacts): SendDecision {
  // 1. Not opted out, not bounced, not a customer.
  if (f.optedOut) return { action: "block", check: "opted_out" };
  if (f.bounced) return { action: "block", check: "bounced" };
  if (f.kind === "reply") {
    // Checks 2 applies; 3-6 (and the customer rule) are about cold mail.
    if (f.excluded) return { action: "block", check: "excluded" };
    return { action: "send" };
  }
  if (f.isCustomer) return { action: "block", check: "customer" };
  // 2. Not on the exclusion list.
  if (f.excluded) return { action: "block", check: "excluded" };
  // 3. The sequence is still active.
  if (f.sequenceStatus !== "active") return { action: "block", check: "sequence_not_active" };
  // 4. Nothing came in since the previous mail.
  if (f.repliedSinceLastMail) return { action: "block", check: "replied" };
  // 5. Under the daily limit.
  if (f.sentToday >= f.dailyLimit) return { action: "wait", check: "daily_limit" };
  // 6. Not in another sequence.
  if (f.inOtherSequence) return { action: "block", check: "other_sequence" };
  return { action: "send" };
}

export const domainOf = (email: string) => email.trim().toLowerCase().split("@")[1] ?? "";

/** An exclusion entry is a full address or a bare domain (`example.be`). */
export function isExcluded(email: string, entries: readonly string[]) {
  const address = email.trim().toLowerCase();
  const domain = domainOf(address);
  return entries.some((raw) => {
    const e = raw.trim().toLowerCase().replace(/^@/, "");
    return e.includes("@") ? e === address : e === domain || domain.endsWith(`.${e}`);
  });
}

/** Random pause between two sends: 2 to 8 minutes. */
export function sendPauseMs(random = Math.random) {
  return Math.round((2 + random() * 6) * 60_000);
}

/**
 * Puts the unsubscribe link in the mail: on the opt-out line when the draft
 * still has it, otherwise as its own line above the signature (or at the
 * end).
 */
export function withUnsubscribeLink(
  body: string,
  url: string,
  optOutLine: string,
  signatureStart: string,
) {
  const linked = `${optOutLine}\nAfmelden: ${url}`;
  if (body.includes(optOutLine)) return body.replace(optOutLine, linked);
  const sig = body.lastIndexOf(signatureStart);
  if (sig > 0) return `${body.slice(0, sig).trimEnd()}\n\n${linked}\n\n${body.slice(sig)}`;
  return `${body.trimEnd()}\n\n${linked}`;
}
