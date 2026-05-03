export const metadata = {
  title: "Privacy — Juke CRM",
  description:
    "How Juke CRM handles personal data, with EU data residency, GDPR compliance, and clear retention rules.",
};

export default function PrivacyPage() {
  return (
    <article className="prose-juke mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
      <header className="mb-10">
        <p className="text-primary text-xs font-semibold uppercase tracking-wider">
          Legal
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Privacy policy
        </h1>
        <p className="text-muted-foreground mt-3 text-sm">
          Last updated: 1 May 2026
        </p>
      </header>

      <div className="space-y-8 text-sm leading-relaxed">
        <p className="text-muted-foreground">
          This document is a starting template. It will be reviewed by counsel
          before public launch. Use it as a good-faith reference for what data
          we collect and how we handle it.
        </p>

        <Section title="Who we are">
          Juke CRM is operated by Juke Coding (jukecoding.be), a Belgian
          freelance developer. Contact: contact@jukecoding.be.
        </Section>

        <Section title="What we collect">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Account data:</b> email address, full name, hashed password
              (managed by Supabase Auth).
            </li>
            <li>
              <b>Workspace data:</b> the records you create — companies,
              contacts, deals, quotes, invoices, notes, tasks, attachments,
              email threads you import.
            </li>
            <li>
              <b>Usage telemetry:</b> error logs, feature usage counters,
              anonymised performance traces. We do not sell or share this.
            </li>
            <li>
              <b>Billing data:</b> handled by Stripe. We store the customer ID
              and the active subscription state, never the card details.
            </li>
          </ul>
        </Section>

        <Section title="Where it lives">
          Data is stored in Postgres on Supabase EU (Frankfurt). Attachments
          and PDFs live in S3-compatible Supabase Storage in the same region.
          AI requests (when used) are routed to Anthropic on the user&apos;s
          configured key. We never train any third-party model on your data.
        </Section>

        <Section title="Retention">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Soft-deleted records are kept for 30 days, then purged
              automatically.
            </li>
            <li>
              When you cancel, the workspace is paused for 30 days; you can
              reactivate or export everything as CSV during that window.
            </li>
            <li>
              After 30 days of cancellation, the workspace and all its data
              are deleted permanently from primary storage. Backups roll
              over within 30 additional days.
            </li>
          </ul>
        </Section>

        <Section title="Your rights (GDPR)">
          You can export, correct, restrict, or delete your data at any time
          from <code>/settings/data</code> and{" "}
          <code>/settings/profile</code>. For a formal DPA or to make a
          data-subject request, email{" "}
          <a href="mailto:contact@jukecoding.be">contact@jukecoding.be</a>.
        </Section>

        <Section title="Sub-processors">
          <ul className="list-disc space-y-1 pl-5">
            <li>Supabase (database, auth, storage) — EU.</li>
            <li>Vercel (hosting, edge runtime) — EU/global.</li>
            <li>Stripe (billing) — EU/global.</li>
            <li>Resend (transactional email) — EU.</li>
            <li>Anthropic (AI features, optional, opt-in via API key).</li>
          </ul>
        </Section>

        <Section title="Cookies">
          We use a single first-party session cookie (Supabase) and a
          preference cookie for sidebar state. No tracking cookies, no
          third-party advertising scripts.
        </Section>
      </div>
    </article>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="font-display text-lg font-semibold tracking-tight">
        {title}
      </h2>
      <div className="text-muted-foreground mt-2">{children}</div>
    </section>
  );
}
