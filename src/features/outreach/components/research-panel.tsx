import { Check, CircleHelp, Minus, Star } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  PAIN_SIGNALS,
  SIGNAL_LABELS,
  type Analysis,
  type Enrichment,
  type Signals,
} from "@/features/outreach/schemas";
import { cn } from "@/lib/utils";

const hostOf = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export function AnalysisCard({ analysis }: { analysis: Analysis }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Why them</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 text-sm">
        {analysis.summary && <p className="leading-relaxed">{analysis.summary}</p>}

        {analysis.painPoints.length > 0 && (
          <ol className="flex flex-col gap-3">
            {analysis.painPoints.map((p, i) => (
              <li key={i} className="flex flex-col gap-1 rounded-lg border p-3">
                <span className="text-muted-foreground text-xs">Signal: {p.signal}</span>
                <span className="font-medium">{p.problem}</span>
                <span>
                  <span className="text-muted-foreground">Juke: </span>
                  {p.solution}
                </span>
                <span>
                  <span className="text-muted-foreground">Gain: </span>
                  {p.benefit}
                </span>
              </li>
            ))}
          </ol>
        )}

        {analysis.hook && (
          <Section title="Opening line">
            <p className="italic">“{analysis.hook}”</p>
          </Section>
        )}
        {analysis.scoreReason && (
          <Section title={`Score ${analysis.score}/5`}>
            <p>{analysis.scoreReason}</p>
          </Section>
        )}
        {analysis.openQuestions.length > 0 && (
          <Section title="Ask in the first call">
            <ul className="list-disc space-y-0.5 pl-4">
              {analysis.openQuestions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
          </Section>
        )}
      </CardContent>
    </Card>
  );
}

export function EnrichmentCard({ enrichment: e }: { enrichment: Enrichment }) {
  const signals = Object.entries(e.signals) as [keyof Signals, boolean | null][];
  const site = e.website;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">What we found</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 text-sm">
        <ul className="grid gap-1 sm:grid-cols-2">
          {signals.map(([key, value]) => {
            const pain = PAIN_SIGNALS.includes(key) && value === true;
            return (
              <li
                key={key}
                className={cn(
                  "flex items-center gap-1.5",
                  value === null && "text-muted-foreground",
                  pain && "font-medium text-amber-700 dark:text-amber-400",
                )}
              >
                {value === true ? (
                  <Check className="size-3.5 shrink-0" />
                ) : value === false ? (
                  <Minus className="text-muted-foreground size-3.5 shrink-0" />
                ) : (
                  <CircleHelp className="size-3.5 shrink-0" />
                )}
                {SIGNAL_LABELS[key]}
              </li>
            );
          })}
        </ul>

        {site?.ok && (
          <Section title="Website">
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
              {site.title && <Item label="Title">{site.title}</Item>}
              {site.description && <Item label="Description">{site.description}</Item>}
              {site.tools.length > 0 && <Item label="Tools">{site.tools.join(", ")}</Item>}
              {site.copyrightYear && <Item label="© year">{site.copyrightYear}</Item>}
              {site.emails.length > 0 && <Item label="Emails">{site.emails.join(", ")}</Item>}
              {site.phones.length > 0 && <Item label="Phones">{site.phones.join(", ")}</Item>}
              {Object.keys(site.socials).length > 0 && (
                <Item label="Socials">
                  <span className="flex flex-wrap gap-x-2">
                    {Object.entries(site.socials).map(([name, url]) => (
                      <a key={name} href={url} target="_blank" rel="noreferrer" className="capitalize hover:underline">
                        {name}
                      </a>
                    ))}
                  </span>
                </Item>
              )}
              <Item label="Pages read">
                <span className="flex flex-col">
                  {site.pagesRead.map((u) => (
                    <a key={u} href={u} target="_blank" rel="noreferrer" className="break-all hover:underline">
                      {hostOf(u)}
                    </a>
                  ))}
                </span>
              </Item>
            </dl>
          </Section>
        )}

        {e.kbo && (
          <Section title="KBO">
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-3 gap-y-1">
              {e.kbo.legalForm && <Item label="Legal form">{e.kbo.legalForm}</Item>}
              {e.kbo.startDate && <Item label="Started">{e.kbo.startDate}</Item>}
              {e.kbo.nace.length > 0 && (
                <Item label="Activities">
                  <span className="flex flex-col">
                    {e.kbo.nace.map((n) => (
                      <span key={n.code}>
                        <span className="text-muted-foreground tabular-nums">{n.code}</span> {n.description}
                      </span>
                    ))}
                  </span>
                </Item>
              )}
            </dl>
          </Section>
        )}

        {e.google && (
          <Section title="Google">
            <p className="flex items-center gap-1">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {e.google.rating ?? "—"} · {e.google.reviewCount ?? 0} reviews
            </p>
            {e.reviewSnippets.length > 0 && (
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {e.reviewSnippets.map((r) => (
                  <li key={r} className="border-l-2 border-amber-500/50 pl-2 italic">
                    {r}
                  </li>
                ))}
              </ul>
            )}
            {e.google.openingHours.length > 0 && (
              <details className="mt-1.5">
                <summary className="text-muted-foreground cursor-pointer text-xs">Opening hours</summary>
                <ul className="mt-1 text-xs">
                  {e.google.openingHours.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </details>
            )}
          </Section>
        )}

        {e.jobs.length > 0 && (
          <Section title="Vacancies">
            <ul className="list-disc space-y-0.5 pl-4">
              {e.jobs.map((j) => (
                <li key={j}>{j}</li>
              ))}
            </ul>
          </Section>
        )}

        {e.notes.length > 0 && (
          <Section title="Not available">
            <ul className="text-muted-foreground space-y-0.5 text-xs">
              {e.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </Section>
        )}

        {site?.ok && site.text && (
          <details>
            <summary className="text-muted-foreground cursor-pointer text-xs">Website text the AI read</summary>
            <p className="bg-muted/40 mt-2 max-h-72 overflow-y-auto rounded p-2 text-xs whitespace-pre-wrap">
              {site.text}
            </p>
          </details>
        )}
      </CardContent>
    </Card>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-muted-foreground text-xs font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children}</dd>
    </>
  );
}
