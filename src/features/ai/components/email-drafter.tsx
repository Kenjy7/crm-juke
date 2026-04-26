"use client";

import { Check, Copy, Mail, Sparkles, Square } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  contactId?: string | null;
  dealId?: string | null;
  companyId?: string | null;
  recipientEmail?: string | null;
  configured: boolean;
  triggerLabel?: string;
};

type Tone = "formal" | "friendly" | "concise";
type Language = "auto" | "nl" | "en";

export function EmailDrafter({
  contactId,
  dealId,
  companyId,
  recipientEmail,
  configured,
  triggerLabel = "Draft email",
}: Props) {
  const [open, setOpen] = useState(false);
  const [intent, setIntent] = useState("");
  const [tone, setTone] = useState<Tone>("formal");
  const [language, setLanguage] = useState<Language>("auto");
  const [output, setOutput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const reset = () => {
    setOutput("");
    setCopied(false);
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const generate = async () => {
    if (!intent.trim()) {
      toast.error("Tell the assistant what the email is about first.");
      return;
    }
    reset();
    setStreaming(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    try {
      const res = await fetch("/api/ai/draft-email", {
        method: "POST",
        signal: ctrl.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contactId: contactId ?? null,
          dealId: dealId ?? null,
          companyId: companyId ?? null,
          intent: intent.trim(),
          tone,
          language,
        }),
      });

      if (!res.ok || !res.body) {
        const text = await res.text().catch(() => "Request failed");
        toast.error(text || `HTTP ${res.status}`);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        setOutput((prev) => prev + decoder.decode(value, { stream: true }));
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      toast.error((err as Error).message || "Failed to draft email");
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const copy = async () => {
    if (!output) return;
    await navigator.clipboard.writeText(output);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  const openMail = () => {
    if (!output) return;
    const subjectMatch = output.match(/\*\*Subject:\*\*\s*(.+)/i);
    const subject = subjectMatch?.[1]?.trim() ?? "";
    const body = output
      .replace(/\*\*Subject:\*\*\s*.+\n+/i, "")
      .replace(/\*\*/g, "");
    const params = new URLSearchParams({ subject, body });
    const to = recipientEmail ? encodeURIComponent(recipientEmail) : "";
    window.open(`mailto:${to}?${params.toString()}`, "_blank");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" disabled={!configured}>
            <Sparkles className="size-4" />
            {triggerLabel}
          </Button>
        }
      />
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Draft email</DialogTitle>
          <DialogDescription>
            Claude drafts a personalised follow-up using this record&apos;s
            notes and activity.
          </DialogDescription>
        </DialogHeader>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="intent">What is the email about?</FieldLabel>
            <Textarea
              id="intent"
              rows={3}
              placeholder="e.g. Send a proposal recap and ask for confirmation by Friday"
              value={intent}
              onChange={(e) => setIntent(e.target.value)}
              disabled={streaming}
            />
          </Field>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="tone">Tone</FieldLabel>
              <Select
                value={tone}
                onValueChange={(v) => setTone((v as Tone) ?? "formal")}
              >
                <SelectTrigger id="tone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="formal">Formal</SelectItem>
                  <SelectItem value="friendly">Friendly</SelectItem>
                  <SelectItem value="concise">Concise</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="language">Language</FieldLabel>
              <Select
                value={language}
                onValueChange={(v) =>
                  setLanguage((v as Language) ?? "auto")
                }
              >
                <SelectTrigger id="language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto-detect</SelectItem>
                  <SelectItem value="nl">Dutch (NL)</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="output">Draft</FieldLabel>
            <div
              id="output"
              className="bg-muted/30 min-h-48 rounded-md border p-3 text-sm whitespace-pre-wrap"
            >
              {output ||
                (streaming ? (
                  <span className="text-muted-foreground">Thinking…</span>
                ) : (
                  <span className="text-muted-foreground">
                    The draft will appear here.
                  </span>
                ))}
            </div>
          </Field>
        </FieldGroup>

        <DialogFooter className="mt-4 flex-wrap gap-2">
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              if (streaming) stop();
              setOpen(false);
            }}
          >
            Close
          </Button>
          {output && !streaming && (
            <>
              <Button type="button" variant="outline" onClick={copy}>
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
                Copy
              </Button>
              <Button type="button" variant="outline" onClick={openMail}>
                <Mail className="size-4" />
                Open in mail
              </Button>
            </>
          )}
          {streaming ? (
            <Button type="button" variant="outline" onClick={stop}>
              <Square className="size-4" />
              Stop
            </Button>
          ) : (
            <Button type="button" onClick={generate} disabled={!configured}>
              <Sparkles className="size-4" />
              {output ? "Regenerate" : "Generate"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
