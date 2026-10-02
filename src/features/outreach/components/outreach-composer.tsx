"use client";

import {
  Ban,
  Check,
  Clock,
  Loader2,
  MailCheck,
  MailX,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sparkles,
  Undo2,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  analyzeProspectAction,
  approveOutreachAction,
  discardDraftAction,
  markBouncedAction,
  researchProspectAction,
  saveDraftAction,
  setOutreachOutcomeAction,
  unqueueOutreachAction,
  writeDraftAction,
  writeFollowUpAction,
} from "@/features/outreach/actions";
import { isGenericAddress } from "@/features/outreach/send-rules";
import { cn } from "@/lib/utils";

type Result<T> = { data?: T; serverError?: string; validationErrors?: unknown } | undefined;

/** Runs a safe action and toasts its error; returns null on failure. */
async function run<T>(p: Promise<Result<T>>): Promise<T | null> {
  try {
    const res = await p;
    if (res?.serverError) {
      toast.error(res.serverError);
      return null;
    }
    if (res?.validationErrors) {
      const errs = res.validationErrors as { fieldErrors?: Record<string, string[]> };
      const first = Object.values(errs.fieldErrors ?? {}).flat()[0];
      toast.error(first ?? "Check the fields and try again.");
      return null;
    }
    return res?.data ?? null;
  } catch {
    toast.error("Something went wrong. Please try again.");
    return null;
  }
}

/** First time: research, analyse and (when it's a fit) write the first mail. */
export function PrepareOutreachButton({
  prospectId,
  label = "Prepare outreach",
  variant = "default",
}: {
  prospectId: string;
  label?: string;
  variant?: "default" | "outline";
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<string | null>(null);

  const start = async () => {
    setPhase("Reading website, KBO and Google…");
    const researched = await run(researchProspectAction({ prospectId }));
    if (!researched) return setPhase(null);

    setPhase("Looking for the best angle…");
    const analysed = await run(analyzeProspectAction({ prospectId }));
    if (!analysed) {
      setPhase(null);
      return router.refresh();
    }

    if (analysed.fit) {
      setPhase("Writing a first mail…");
      await run(writeDraftAction({ prospectId }));
    } else {
      toast.message(`Fit score ${analysed.score}/5: the AI advises not to mail this one.`);
    }
    setPhase(null);
    router.refresh();
  };

  return (
    <Button onClick={start} disabled={phase !== null} variant={variant}>
      {phase ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
      {phase ?? label}
    </Button>
  );
}

/** Fetch the facts again and redo the analysis; leaves the draft alone. */
export function RefreshResearchButton({ prospectId }: { prospectId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        if (await run(researchProspectAction({ prospectId }))) {
          await run(analyzeProspectAction({ prospectId }));
        }
        setBusy(false);
        router.refresh();
      }}
    >
      {busy ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
      {busy ? "Researching…" : "Research again"}
    </Button>
  );
}

export type ComposerState = {
  prospectId: string;
  status: string;
  sequenceStatus: string;
  step: number;
  hasAnalysis: boolean;
  firstSent: boolean;
  followUpDue: boolean;
  followUpsLeft: boolean;
  contactName: string | null;
  recipientEmail: string | null;
  /** The address a person agreed to be mailed at, if any. */
  consentEmail: string | null;
  salutation: "u" | "jullie";
  subject: string | null;
  body: string | null;
  emailOptions: string[];
  canSend: boolean;
  /** Why the last approved mail didn't go out (a send check or a send error). */
  lastError: string | null;
  /** When the queued mail is expected to go out, in words. */
  queueNote: string | null;
};

export function OutreachComposer({ state }: { state: ComposerState }) {
  const router = useRouter();
  const [contactName, setContactName] = useState(state.contactName ?? "");
  const [to, setTo] = useState(state.recipientEmail ?? "");
  const [consent, setConsent] = useState(false);
  const [salutation, setSalutation] = useState<"u" | "jullie">(state.salutation);
  const [subject, setSubject] = useState(state.subject ?? "");
  const [body, setBody] = useState(state.body ?? "");
  const [busy, setBusy] = useState<string | null>(null);

  const { prospectId } = state;
  const hasDraft = state.status === "draft_ready";
  const dirty =
    contactName !== (state.contactName ?? "") ||
    to !== (state.recipientEmail ?? "") ||
    salutation !== state.salutation ||
    subject !== (state.subject ?? "") ||
    body !== (state.body ?? "");

  const act = async <T,>(label: string, p: () => Promise<Result<T>>, ok?: string) => {
    setBusy(label);
    const data = await run(p());
    setBusy(null);
    if (data !== null) {
      if (ok) toast.success(ok);
      router.refresh();
    }
    return data;
  };

  const save = () =>
    act(
      "save",
      () =>
        saveDraftAction({
          prospectId,
          contactName: contactName || null,
          recipientEmail: to || null,
          salutation,
          subject: subject || null,
          body: body || null,
        }),
      "Saved",
    );

  const rewrite = () =>
    act("rewrite", () =>
      writeDraftAction({ prospectId, contactName: contactName.trim() || null, salutation }),
    );

  const approve = () =>
    act(
      "approve",
      () =>
        approveOutreachAction({
          prospectId,
          contactName: contactName || null,
          recipientEmail: to,
          salutation,
          subject,
          body,
          personalConsent: consent,
        }),
      "Approved: it goes out in the next send slot",
    );

  const outcome = (
    o: "replied" | "not_interested" | "resume" | "opted_out" | "skipped" | "reopen",
    msg: string,
  ) =>
    act(o, () => setOutreachOutcomeAction({ prospectId, outcome: o }), msg);

  const closed = ["replied", "opted_out", "no_reply", "blocked"].includes(state.status);
  const isFollowUp = state.firstSent;
  // After an answer the draft is a reply to that person, not the next
  // mail of the sequence.
  const isReply = state.sequenceStatus === "answered";
  const consentGiven = !!state.consentEmail && state.consentEmail.toLowerCase() === to.trim().toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      {state.status === "skipped" && (
        <Notice tone="amber">
          The AI advises not to mail this one (see the reason on the right).
          {state.hasAnalysis && !state.firstSent && (
            <Button size="sm" variant="outline" className="mt-2 w-fit" disabled={!!busy} onClick={rewrite}>
              <Sparkles className="size-4" />
              Write a mail anyway
            </Button>
          )}
        </Notice>
      )}

      {state.status === "enriched" && (
        <Notice>
          {state.hasAnalysis ? "Analysed, no mail written yet." : "Researched, not analysed yet."}
          <Button
            size="sm"
            variant="outline"
            className="mt-2 w-fit"
            disabled={!!busy}
            onClick={() =>
              act("analyse", async (): Promise<Result<unknown>> => {
                if (!state.hasAnalysis) {
                  const r = await analyzeProspectAction({ prospectId });
                  if (!r?.data?.fit) return r;
                }
                return writeDraftAction({ prospectId });
              })
            }
          >
            {busy === "analyse" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {state.hasAnalysis ? "Write a mail" : "Analyse and write a mail"}
          </Button>
        </Notice>
      )}

      {state.status === "sent" && (
        <Notice tone={state.followUpDue ? "sky" : undefined}>
          {state.followUpsLeft
            ? state.followUpDue
              ? `No answer yet: follow-up ${state.step} is due.`
              : `Waiting for an answer. Follow-up ${state.step} is planned.`
            : "Both follow-ups sent. This closes as “no reply” if nothing comes in."}
          {state.followUpsLeft && (
            <Button
              size="sm"
              variant={state.followUpDue ? "default" : "outline"}
              className="mt-2 w-fit"
              disabled={!!busy}
              onClick={() => act("follow", () => writeFollowUpAction({ prospectId }))}
            >
              {busy === "follow" ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              Write follow-up {state.step}
            </Button>
          )}
        </Notice>
      )}

      {state.status === "queued" && (
        <Notice tone="sky">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Clock className="size-4" />
            Approved, waiting in the send queue
          </span>
          <span className="text-muted-foreground">
            {state.queueNote ??
              "It goes out on a workday between 8:30 and 17:00, a few minutes after the previous one, once every check passes."}
          </span>
          <div className="bg-background mt-2 rounded-md border px-3 py-2">
            <div className="text-xs">
              <span className="text-muted-foreground">To</span> {state.recipientEmail}
            </div>
            <div className="text-sm font-medium">{state.subject}</div>
            <p className="text-muted-foreground mt-1 line-clamp-6 text-sm whitespace-pre-line">{state.body}</p>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 w-fit"
            disabled={!!busy}
            onClick={() => act("unqueue", () => unqueueOutreachAction({ prospectId }), "Back to draft")}
          >
            {busy === "unqueue" ? <Loader2 className="size-4 animate-spin" /> : <Undo2 className="size-4" />}
            Back to draft
          </Button>
        </Notice>
      )}

      {state.status === "blocked" && (
        <Notice tone="amber">
          Not sent: {state.lastError ?? "a send check stopped this mail."} The sequence is stopped.
        </Notice>
      )}

      {hasDraft && state.lastError && (
        <Notice tone="amber">The last attempt didn&apos;t go out: {state.lastError}</Notice>
      )}

      {state.status === "replied" && state.sequenceStatus === "paused" && (
        <Notice tone="sky">
          <span className="font-medium">An answer came in. The sequence is paused.</span>
          <span className="text-muted-foreground">Read it in the history below, then say what it is.</span>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" disabled={!!busy} onClick={() => outcome("replied", "Marked as answered")}>
              <MailCheck className="size-4" />
              Interested / a question
            </Button>
            <Button size="sm" variant="outline" disabled={!!busy} onClick={() => outcome("not_interested", "Stopped: not interested")}>
              <X className="size-4" />
              Not interested
            </Button>
            <Button size="sm" variant="outline" disabled={!!busy} onClick={() => outcome("opted_out", "Won't be mailed again")}>
              <Ban className="size-4" />
              Unsubscribe
            </Button>
            <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => outcome("resume", "Sequence resumed")}>
              <RotateCcw className="size-4" />
              Out of office: resume
            </Button>
          </div>
        </Notice>
      )}
      {state.status === "replied" && state.sequenceStatus === "answered" && (
        <Notice tone="emerald">They answered. Follow-ups are stopped; continue from the lead.</Notice>
      )}
      {state.status === "replied" && state.sequenceStatus === "stopped" && (
        <Notice>They aren&apos;t interested. Outreach stopped.</Notice>
      )}
      {state.status === "opted_out" && <Notice tone="amber">They asked not to be mailed anymore. Never contact again.</Notice>}
      {state.status === "no_reply" && <Notice>No answer after two follow-ups. Outreach stopped.</Notice>}

      {hasDraft && !state.canSend && (
        <Notice tone="amber">
          <span>
            No mailbox connected yet, so this cannot be sent. Connect contact@jukecoding.be in{" "}
            <Link href="/settings/email" className="font-medium underline">
              Settings → Email
            </Link>
            . You can already edit and save the draft.
          </span>
        </Notice>
      )}

      {hasDraft && (
        <FieldGroup className="gap-4">
          {!isFollowUp && (
            <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
              <Field>
                <FieldLabel htmlFor="contactName">Contact person (first name)</FieldLabel>
                <Input
                  id="contactName"
                  value={contactName}
                  placeholder="Empty: “Beste team van …”"
                  onChange={(e) => setContactName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Address them as</FieldLabel>
                <div className="flex gap-1">
                  {(["u", "jullie"] as const).map((s) => (
                    <Button
                      key={s}
                      type="button"
                      size="sm"
                      variant={salutation === s ? "secondary" : "ghost"}
                      onClick={() => setSalutation(s)}
                    >
                      {s}
                    </Button>
                  ))}
                </div>
              </Field>
            </div>
          )}
          <Field>
            <FieldLabel htmlFor="to">To</FieldLabel>
            <Input
              id="to"
              type="email"
              value={to}
              placeholder="name@business.be"
              disabled={isFollowUp}
              onChange={(e) => setTo(e.target.value)}
            />
            {!isFollowUp && state.emailOptions.filter((e) => e !== to).length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {state.emailOptions
                  .filter((e) => e !== to)
                  .map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => setTo(e)}
                      className="bg-muted hover:bg-muted/70 rounded px-1.5 py-0.5 text-xs"
                    >
                      {e}
                    </button>
                  ))}
              </div>
            )}
            {!isReply && to.includes("@") && !isGenericAddress(to) && (
              consentGiven ? (
                <p className="text-muted-foreground text-xs">
                  Personal address, mailed with the consent you recorded.
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    A personal address. Cold mail only goes to shared inboxes (info@, contact@…), so this one is
                    refused unless the person agreed to be mailed.
                  </p>
                  <label className="flex items-center gap-2 text-xs">
                    <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} />
                    This person agreed to be mailed at this address
                  </label>
                </div>
              )
            )}
            {!to && !isFollowUp && (
              <p className="text-muted-foreground text-xs">
                No address found on their website or in the KBO. Look one up, or call them first.
              </p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="subject">Subject</FieldLabel>
            <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="body">
              {isReply ? "Reply" : isFollowUp ? `Follow-up ${state.step}` : "First mail"}
              <span className="text-muted-foreground ml-auto text-xs font-normal tabular-nums">
                {wordCount(body)} words
              </span>
            </FieldLabel>
            <Textarea
              id="body"
              value={body}
              rows={16}
              className="font-[inherit] leading-relaxed"
              onChange={(e) => setBody(e.target.value)}
            />
            <p className="text-muted-foreground text-xs">
              {isReply
                ? "The AI's proposed reply: make it yours before approving. It goes out from your own mailbox in the next send slot, without the cold-mail limits."
                : "A starting point: make it sound like you before approving. Approved mails go out from your own mailbox on workdays between 8:30 and 17:00, a few minutes apart, with an unsubscribe link added."}
            </p>
          </Field>

          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={!!busy || !state.canSend || !to || !subject || !body} onClick={approve}>
              {busy === "approve" ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              Approve
            </Button>
            <Button variant="outline" disabled={!!busy || !dirty} onClick={save}>
              <Save className="size-4" />
              Save
            </Button>
            {!isFollowUp ? (
              <Button variant="ghost" disabled={!!busy} onClick={rewrite} title="Write a new version with the name and form of address above">
                {busy === "rewrite" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                Rewrite
              </Button>
            ) : (
              <Button
                variant="ghost"
                disabled={!!busy}
                onClick={() => act("discard", () => discardDraftAction({ prospectId }))}
              >
                <Trash2 className="size-4" />
                Discard
              </Button>
            )}
          </div>
        </FieldGroup>
      )}

      <div className="flex flex-wrap gap-2 border-t pt-4">
        {state.firstSent && !closed && (
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => outcome("replied", "Marked as replied")}>
            <MailCheck className="size-4" />
            They replied
          </Button>
        )}
        {state.firstSent && state.status !== "opted_out" && state.sequenceStatus !== "paused" && (
          <Button size="sm" variant="outline" disabled={!!busy} onClick={() => outcome("opted_out", "Won't be mailed again")}>
            <Ban className="size-4" />
            Asked to stop
          </Button>
        )}
        {state.firstSent && !closed && (
          <Button
            size="sm"
            variant="ghost"
            disabled={!!busy}
            onClick={() => act("bounced", () => markBouncedAction({ prospectId }), "Marked as bounced; never mailed again")}
          >
            <MailX className="size-4" />
            Bounced
          </Button>
        )}
        {!state.firstSent && state.status !== "skipped" && (
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => outcome("skipped", "Moved to closed")}>
            <X className="size-4" />
            Not a fit
          </Button>
        )}
        {["skipped", "replied", "no_reply", "blocked"].includes(state.status) && state.sequenceStatus !== "paused" && (
          <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => outcome("reopen", "Reopened")}>
            <RotateCcw className="size-4" />
            Reopen
          </Button>
        )}
        {state.status === "draft_ready" && !dirty && to && (
          <span className="text-muted-foreground ml-auto inline-flex items-center gap-1 text-xs">
            <Check className="size-3.5" /> Draft saved
          </span>
        )}
      </div>
    </div>
  );
}

function wordCount(s: string) {
  // Up to the opt-out line: that and the signature don't count.
  const main = s.split("Liever geen mails meer")[0] ?? s;
  return main.split(/\s+/).filter(Boolean).length;
}

function Notice({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: "amber" | "sky" | "emerald";
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-lg border px-3 py-2.5 text-sm",
        tone === "amber" && "border-amber-500/30 bg-amber-500/10",
        tone === "sky" && "border-sky-500/30 bg-sky-500/10",
        tone === "emerald" && "border-emerald-500/30 bg-emerald-500/10",
        !tone && "bg-muted/40",
      )}
    >
      {children}
    </div>
  );
}
