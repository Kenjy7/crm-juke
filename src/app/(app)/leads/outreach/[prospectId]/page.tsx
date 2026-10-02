import { ArrowLeft, ExternalLink, Globe, Phone, UserRound } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  OutreachComposer,
  PrepareOutreachButton,
  RefreshResearchButton,
} from "@/features/outreach/components/outreach-composer";
import { OutreachTimeline } from "@/features/outreach/components/outreach-timeline";
import { AnalysisCard, EnrichmentCard } from "@/features/outreach/components/research-panel";
import { ScoreBadge } from "@/features/outreach/components/score-badge";
import { SequenceBadge } from "@/features/outreach/components/sequence-badge";
import { MAX_FOLLOW_UPS } from "@/features/outreach/follow-up";
import { OutreachTaskList } from "@/features/outreach/components/task-list";
import { getOutreach, getQueueStatus, listTasksForOutreach } from "@/features/outreach/queries";
import { brusselsDateString } from "@/features/outreach/task-rules";
import { canCurrentUserSendEmail } from "@/features/mail-accounts/queries";
import {
  OUTREACH_STATUS_LABELS,
  SECTOR_LABELS,
} from "@/features/outreach/schemas";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const hostOf = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export default async function OutreachDetailPage({
  params,
}: {
  params: Promise<{ prospectId: string }>;
}) {
  const { prospectId } = await params;
  if (!z.uuid().safeParse(prospectId).success) notFound();
  const detail = await getOutreach(prospectId);
  if (!detail) notFound();

  const { prospect: p, outreach: o, messages } = detail;
  const [canSend, queue, openTasks] = await Promise.all([
    canCurrentUserSendEmail(),
    o?.status === "queued" ? getQueueStatus() : null,
    o ? listTasksForOutreach(o.id) : [],
  ]);
  // The most recent outgoing mail of this outreach that didn't go out.
  const lastOut = messages.filter((m) => m.direction === "out" && m.step !== null).at(-1);
  const lastError = lastOut?.status === "failed" ? lastOut.error : null;
  const contactId = o?.contactId ?? p.contactId;
  const site = o?.enrichment?.website?.url ?? p.website;

  const emailOptions = [
    ...new Set(
      [p.email, o?.enrichment?.kbo?.email, ...(o?.enrichment?.website?.emails ?? [])].filter(
        (e): e is string => Boolean(e),
      ),
    ),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/leads/outreach" />}>
          <ArrowLeft className="size-4" />
          Outreach
        </Button>
      </div>
      <PageHeader
        eyebrow="Outreach"
        title={p.name}
        description={[
          o?.sector ? SECTOR_LABELS[o.sector as keyof typeof SECTOR_LABELS] : p.category,
          [p.postalCode, p.city].filter(Boolean).join(" "),
        ]
          .filter(Boolean)
          .join(" · ")}
        badges={
          o && (
            <>
              <ScoreBadge score={o.score} />
              <span className="text-muted-foreground text-xs">{OUTREACH_STATUS_LABELS[o.status]}</span>
              {o.firstSentAt && (
                <SequenceBadge
                  summary={{
                    sequenceStatus: o.sequenceStatus,
                    mailsSent: messages.filter(
                      (m) => m.direction === "out" && m.status === "sent" && m.step !== null,
                    ).length,
                    nextActionAt: o.nextActionAt,
                    nextActionType: o.nextActionType,
                  }}
                />
              )}
            </>
          )
        }
        actions={
          <>
            {site && (
              <Button variant="outline" size="sm" render={<a href={site} target="_blank" rel="noreferrer" />}>
                <Globe className="size-4" />
                {hostOf(site)}
              </Button>
            )}
            {p.phone && (
              <Button variant="outline" size="sm" render={<a href={`tel:${p.phone}`} />}>
                <Phone className="size-4" />
                {p.phone}
              </Button>
            )}
            {p.mapsUrl && (
              <Button variant="outline" size="sm" render={<a href={p.mapsUrl} target="_blank" rel="noreferrer" />}>
                <ExternalLink className="size-4" />
                Maps
              </Button>
            )}
            {contactId && (
              <Button variant="outline" size="sm" render={<Link href={`/contacts/${contactId}`} />}>
                <UserRound className="size-4" />
                Lead
              </Button>
            )}
          </>
        }
      />

      {!o ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-6">
            <p className="text-muted-foreground max-w-xl text-sm">
              The CRM reads their website (homepage, contact and jobs page), the KBO and Google reviews, looks for
              signs of manual work, scores the fit and writes a first mail for you to finish. Nothing is sent until
              you approve it.
            </p>
            <PrepareOutreachButton prospectId={p.id} />
          </CardContent>
        </Card>
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div className="flex flex-col gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Mail</CardTitle>
              </CardHeader>
              <CardContent>
                <OutreachComposer
                  // Fresh state whenever the server copy changes (new draft, sent, …).
                  key={o.updatedAt.toISOString()}
                  state={{
                    prospectId: p.id,
                    status: o.status,
                    sequenceStatus: o.sequenceStatus,
                    step: o.step,
                    hasAnalysis: o.analysis !== null,
                    firstSent: o.firstSentAt !== null,
                    followUpDue:
                      o.status === "sent" &&
                      o.step <= MAX_FOLLOW_UPS &&
                      o.nextActionAt !== null &&
                      o.nextActionAt <= new Date(),
                    followUpsLeft: o.step <= MAX_FOLLOW_UPS,
                    contactName: o.contactName,
                    recipientEmail: o.recipientEmail,
                    consentEmail: o.consentEmail,
                    salutation: o.salutation,
                    subject: o.subject,
                    body: o.body,
                    emailOptions,
                    canSend,
                    lastError,
                    queueNote: queue?.note ?? null,
                  }}
                />
              </CardContent>
            </Card>

            {openTasks.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Tasks</CardTitle>
                </CardHeader>
                <CardContent>
                  <OutreachTaskList
                    tasks={openTasks.map((t) => ({
                      id: t.id,
                      type: t.type,
                      dueDate: t.dueDate,
                      note: t.note,
                      prospectId: null,
                      name: p.name,
                      phone: p.phone,
                      linkedinUrl: o.enrichment?.website?.socials.linkedin ?? null,
                    }))}
                    today={brusselsDateString(new Date())}
                  />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-base">History</CardTitle>
              </CardHeader>
              <CardContent>
                <OutreachTimeline messages={messages} />
              </CardContent>
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            {o.analysis ? (
              <AnalysisCard analysis={o.analysis} />
            ) : (
              <Card>
                <CardContent className="text-muted-foreground py-6 text-sm">Not analysed yet.</CardContent>
              </Card>
            )}
            {o.enrichment && <EnrichmentCard enrichment={o.enrichment} />}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs">
                {o.enrichedAt && `Researched ${dateFormatter.format(o.enrichedAt)}`}
              </span>
              <RefreshResearchButton prospectId={p.id} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
