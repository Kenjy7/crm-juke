import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Pricing — Juke CRM",
  description:
    "Flat per-seat pricing. No per-feature upsell, no per-document fees. 14-day free trial.",
};

const TIERS = [
  {
    name: "Starter",
    price: "€19",
    cadence: "per user / month",
    blurb: "Everything you need to replace your spreadsheet stack.",
    features: [
      "Unlimited contacts, deals, tasks, notes",
      "Quotes + invoices with BTW logic",
      "VIES VAT validation",
      "Customer portal + public quote share",
      "Time tracking → invoice",
      "AI summaries (bring your own Claude key)",
      "CSV import + export",
      "Email support",
    ],
    ctaLabel: "Start 14-day trial",
    href: "/signup",
    accent: false,
  },
  {
    name: "Pro",
    price: "€39",
    cadence: "per user / month",
    blurb:
      "For agencies who run on automation and need everything wired up.",
    features: [
      "Everything in Starter",
      "Peppol e-invoicing (when launched)",
      "Recurring invoices + Stripe payment links",
      "Workflow automations (Zapier-light, native)",
      "Lead forms + Apollo enrichment",
      "AI summaries + email drafter (we provide Claude)",
      "API keys + webhooks",
      "Priority support",
    ],
    ctaLabel: "Start 14-day trial",
    href: "/signup",
    accent: true,
  },
];

const FAQ = [
  {
    q: "Is there a free plan?",
    a: "Every paid plan starts with a 14-day trial — no credit card required. After the trial, you pick a plan or your workspace is paused (data is kept for 30 days).",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Cancel from billing settings, keep using the workspace until the period ends, and export everything as CSV before you leave.",
  },
  {
    q: "Where is my data stored?",
    a: "Postgres on Supabase EU (Frankfurt). PDFs and attachments live in S3-compatible Supabase Storage in the same region. Single-tenant database with row-level security per workspace.",
  },
  {
    q: "Do you support multi-user workspaces?",
    a: "Yes — invite teammates with member / admin / owner roles. Pricing is per active user.",
  },
  {
    q: "Is this GDPR-compliant?",
    a: "Yes. Data stays in the EU, you're in control of exports/deletes, and we sign a DPA for any workspace that asks.",
  },
  {
    q: "Open source?",
    a: "Not yet. We may open-source parts (the BTW engine, the Peppol bits) once they stabilise.",
  },
];

export default function PricingPage() {
  return (
    <>
      <section className="border-border/40 border-b">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center sm:px-6 sm:py-24 lg:px-8">
          <p className="text-primary text-xs font-semibold uppercase tracking-wider">
            Pricing
          </p>
          <h1 className="font-display mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            Flat. Per seat. No surprises.
          </h1>
          <p className="text-muted-foreground mx-auto mt-4 max-w-2xl text-base sm:text-lg">
            Two plans, both per active user. Quotes, invoices, automations,
            and PDFs aren&apos;t metered — the only thing that scales is your
            team.
          </p>
        </div>
      </section>

      <section>
        <div className="mx-auto grid max-w-5xl gap-6 px-4 py-16 sm:grid-cols-2 sm:px-6 sm:py-20 lg:px-8">
          {TIERS.map((tier) => (
            <div
              key={tier.name}
              className={
                tier.accent
                  ? "from-primary/5 to-accent/10 ring-primary/20 relative flex flex-col gap-5 overflow-hidden rounded-3xl bg-gradient-to-br p-8 ring-1"
                  : "border-border/60 relative flex flex-col gap-5 rounded-3xl border p-8"
              }
            >
              {tier.accent && (
                <div className="bg-primary text-primary-foreground absolute top-6 right-6 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                  Most popular
                </div>
              )}
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  {tier.name}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  {tier.blurb}
                </p>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-5xl font-semibold tracking-tight">
                  {tier.price}
                </span>
                <span className="text-muted-foreground text-sm">
                  {tier.cadence}
                </span>
              </div>
              <ul className="space-y-2.5">
                {tier.features.map((f) => (
                  <li
                    key={f}
                    className="flex gap-2 text-sm leading-relaxed"
                  >
                    <CheckCircle2 className="text-primary mt-0.5 size-4 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-auto pt-2">
                <Button
                  size="lg"
                  variant={tier.accent ? "default" : "outline"}
                  className="w-full"
                  render={<Link href={tier.href} />}
                >
                  {tier.ctaLabel}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="border-border/40 border-t">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <h2 className="font-display mb-8 text-center text-2xl font-semibold tracking-tight sm:text-3xl">
            FAQ
          </h2>
          <dl className="divide-border/60 divide-y">
            {FAQ.map((item) => (
              <div key={item.q} className="py-5">
                <dt className="font-medium">{item.q}</dt>
                <dd className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  {item.a}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
