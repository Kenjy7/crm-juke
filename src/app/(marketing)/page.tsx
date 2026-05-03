import {
  ArrowRight,
  CheckCircle2,
  FileText,
  Globe,
  KanbanSquare,
  Receipt,
  Sparkles,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Differentiators />
      <FeatureGrid />
      <ClosingCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="from-primary/5 via-background to-background pointer-events-none absolute inset-0 bg-gradient-to-b"
        aria-hidden
      />
      <div className="from-accent/10 pointer-events-none absolute -top-40 left-1/2 -z-0 size-[40rem] -translate-x-1/2 rounded-full bg-gradient-radial blur-3xl" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 sm:pb-24 sm:pt-28 lg:px-8 lg:pt-32">
        <div className="mx-auto max-w-3xl text-center">
          <div className="border-border/60 bg-background/60 text-muted-foreground mb-6 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs backdrop-blur">
            <Sparkles className="text-primary size-3.5" />
            Built for Belgian freelancers &amp; agencies
          </div>
          <h1 className="font-display text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            A CRM that{" "}
            <span className="text-primary">speaks BTW</span>,
            <br />
            quotes, and Peppol.
          </h1>
          <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-base leading-relaxed sm:text-lg">
            Track deals, send quotes with the right VAT logic, convert to
            invoices, and let Claude draft the follow-up emails. No bloat,
            no per-seat pricing tricks — just the tool a freelance dev or
            small agency in BE / NL actually needs.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" render={<Link href="/signup" />}>
              Start free
              <ArrowRight className="size-4" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              render={<Link href="/pricing" />}
            >
              See pricing
            </Button>
          </div>
          <p className="text-muted-foreground mt-4 text-xs">
            14-day free trial · no credit card required
          </p>
        </div>
      </div>
    </section>
  );
}

const DIFFERENTIATORS = [
  {
    icon: Globe,
    title: "VIES + Peppol from day one",
    body: "Verify VAT numbers in one click. Mark companies as Peppol-ready and (soon) issue e-invoices that hit your customer's accounting software directly.",
  },
  {
    icon: Sparkles,
    title: "Claude inside the CRM",
    body: "AI summaries on every record, follow-up email drafts in your tone, line-item subjects suggested from quote contents, daily briefings on what to chase.",
  },
  {
    icon: Receipt,
    title: "Quote → invoice → paid",
    body: "Multi-currency, automatic Belgian BTW rules (incl. reverse-charge), Stripe payment links, recurring invoices, and a customer portal — without the per-document upcharge.",
  },
];

function Differentiators() {
  return (
    <section className="border-border/40 border-t">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="text-primary text-xs font-semibold uppercase tracking-wider">
            Why Juke
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Built for the way Belgian devs actually invoice.
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {DIFFERENTIATORS.map((d) => (
            <div
              key={d.title}
              className="bg-card ring-foreground/10 flex flex-col gap-4 rounded-2xl p-6 ring-1"
            >
              <span className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-xl">
                <d.icon className="size-5" />
              </span>
              <h3 className="font-display text-lg font-semibold tracking-tight">
                {d.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {d.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  {
    icon: KanbanSquare,
    title: "Pipeline & deals",
    body: "Customisable stages, kanban view, deal forecast, win/loss reasons, time-to-close analytics.",
  },
  {
    icon: FileText,
    title: "Quotes & PDFs",
    body: "Branded PDF, public share link, accept/reject online, line item templates, BTW per category (6/12/21).",
  },
  {
    icon: Receipt,
    title: "Invoices & payments",
    body: "Convert from quote, recurring invoices, Stripe payment links, overdue reminders, customer portal.",
  },
  {
    icon: Workflow,
    title: "Automations",
    body: "Trigger emails, tasks, or webhooks when a deal moves stage or a payment lands. Zapier-light, built-in.",
  },
  {
    icon: Sparkles,
    title: "AI assistant",
    body: "Daily briefing, record summaries, email drafter (Dutch/English), quote-subject suggester. Bring your own Claude key or use ours.",
  },
  {
    icon: Globe,
    title: "Belgian compliance",
    body: "VIES VAT validation, Peppol e-invoicing readiness, EU reverse-charge rules, BE/NL postal formats.",
  },
];

function FeatureGrid() {
  return (
    <section className="border-border/40 border-t">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="mx-auto mb-12 max-w-2xl text-center">
          <p className="text-primary text-xs font-semibold uppercase tracking-wider">
            Everything you need
          </p>
          <h2 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            One tool, end-to-end.
          </h2>
          <p className="text-muted-foreground mt-4 text-base">
            From first email to paid invoice. Without juggling Pipedrive,
            Stripe, Notion, and a spreadsheet.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="border-border/60 flex flex-col gap-3 rounded-xl border p-5"
            >
              <span className="text-primary">
                <f.icon className="size-5" />
              </span>
              <h3 className="font-display text-base font-semibold tracking-tight">
                {f.title}
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {f.body}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const HIGHLIGHTS = [
  "VIES VAT lookup",
  "Peppol-ready customers",
  "Multi-currency quotes",
  "Recurring invoices",
  "Time-tracked invoicing",
  "Customer portal",
  "Public quote acceptance",
  "Workflow automations",
  "Claude-powered email drafter",
  "API + webhooks",
];

function ClosingCta() {
  return (
    <section className="border-border/40 border-t">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="from-primary/5 to-accent/10 ring-foreground/10 relative overflow-hidden rounded-3xl bg-gradient-to-br px-6 py-12 ring-1 sm:px-12 sm:py-16">
          <div className="grid gap-10 lg:grid-cols-[1fr_1fr] lg:items-center">
            <div>
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Stop duct-taping your sales stack.
              </h2>
              <p className="text-muted-foreground mt-4 text-base leading-relaxed">
                Juke replaces Pipedrive + Billit + Notion + that &quot;follow up
                — Sarah&quot; sticky note. 14-day trial, then €19/month per
                seat.
              </p>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Button size="lg" render={<Link href="/signup" />}>
                  Start your trial
                  <ArrowRight className="size-4" />
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  render={<Link href="/pricing" />}
                >
                  Pricing details
                </Button>
              </div>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {HIGHLIGHTS.map((h) => (
                <li
                  key={h}
                  className="text-muted-foreground inline-flex items-center gap-2 text-sm"
                >
                  <CheckCircle2 className="text-primary size-4 shrink-0" />
                  {h}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
