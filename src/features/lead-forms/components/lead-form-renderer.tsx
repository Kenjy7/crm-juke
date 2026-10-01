"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_LABELS, type LeadFormField } from "@/features/lead-forms/schemas";
import { safeHttpUrl } from "@/lib/safe-url";

type FieldDef = { key: string; label: string; required: boolean };

const TEXTAREA_FIELDS = new Set<string>(["message"]);
const EMAIL_FIELDS = new Set<string>(["email"]);
const TEL_FIELDS = new Set<string>(["phone"]);
const URL_FIELDS = new Set<string>(["website"]);

export function LeadFormRenderer({
  slug,
  fields,
  successMessage,
  redirectUrl,
}: {
  slug: string;
  fields: FieldDef[];
  successMessage: string;
  redirectUrl: string | null;
}) {
  const redirectTo = safeHttpUrl(redirectUrl);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    const fd = new FormData(e.currentTarget);
    const payload: Record<string, string> = {};
    for (const [k, v] of fd.entries()) {
      if (typeof v === "string") payload[k] = v;
    }

    try {
      const res = await fetch(`/api/forms/${slug}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(data.error ?? `Submission failed (${res.status})`);
      }
      setSubmitted(true);
      if (redirectTo) {
        setTimeout(() => {
          window.location.assign(redirectTo);
        }, 800);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="space-y-2 text-center">
        <p className="text-emerald-700 dark:text-emerald-400 font-medium">
          {successMessage}
        </p>
        {redirectTo && (
          <p className="text-muted-foreground text-xs">Redirecting…</p>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <FieldGroup>
        {fields.map((f) => {
          const id = `lf-${f.key}`;
          const fallbackLabel =
            FIELD_LABELS[f.key as LeadFormField] ?? f.label ?? f.key;
          return (
            <Field key={f.key}>
              <FieldLabel htmlFor={id}>
                {f.label || fallbackLabel}
                {f.required && <span className="text-destructive ml-1">*</span>}
              </FieldLabel>
              {TEXTAREA_FIELDS.has(f.key) ? (
                <Textarea
                  id={id}
                  name={f.key}
                  rows={4}
                  required={f.required}
                />
              ) : (
                <Input
                  id={id}
                  name={f.key}
                  type={
                    EMAIL_FIELDS.has(f.key)
                      ? "email"
                      : TEL_FIELDS.has(f.key)
                        ? "tel"
                        : URL_FIELDS.has(f.key)
                          ? "url"
                          : "text"
                  }
                  required={f.required}
                />
              )}
            </Field>
          );
        })}
        {/* Honeypot — must stay invisible to humans. */}
        <input
          type="text"
          name="website2"
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />
      </FieldGroup>

      {error && <p className="text-destructive mt-3 text-sm">{error}</p>}

      <Button type="submit" className="mt-4 w-full" disabled={submitting}>
        {submitting ? "Sending…" : "Submit"}
      </Button>
    </form>
  );
}
