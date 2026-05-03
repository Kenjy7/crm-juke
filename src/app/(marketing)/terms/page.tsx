export const metadata = {
  title: "Terms — Juke CRM",
  description:
    "Terms of service for Juke CRM — what you can expect from us and what we expect from you.",
};

export default function TermsPage() {
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
      <header className="mb-10">
        <p className="text-primary text-xs font-semibold uppercase tracking-wider">
          Legal
        </p>
        <h1 className="font-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
          Terms of service
        </h1>
        <p className="text-muted-foreground mt-3 text-sm">
          Last updated: 1 May 2026
        </p>
      </header>

      <div className="space-y-8 text-sm leading-relaxed">
        <p className="text-muted-foreground">
          This is a starter template. It will be reviewed by counsel before
          public launch.
        </p>

        <Section title="The deal">
          You sign up, we give you a workspace, you bring your data, you pay
          per active user per month. We don&apos;t sell your data. You can
          export and leave at any time.
        </Section>

        <Section title="Acceptable use">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              Don&apos;t use Juke CRM to send unsolicited bulk email or to
              run anything illegal.
            </li>
            <li>
              Don&apos;t store data on people who have asked you to delete
              their data — that&apos;s on you, not us.
            </li>
            <li>
              The AI features are opt-in. Don&apos;t feed personal data into
              them that you wouldn&apos;t hand to a third party.
            </li>
          </ul>
        </Section>

        <Section title="Billing">
          <ul className="list-disc space-y-1 pl-5">
            <li>14-day free trial, no card needed.</li>
            <li>
              After the trial, you pick a plan. We charge in advance, monthly
              or annually.
            </li>
            <li>
              Add or remove seats anytime; we prorate to the next invoice.
            </li>
            <li>VAT is added per Belgian/EU rules.</li>
          </ul>
        </Section>

        <Section title="Cancellation">
          Cancel anytime from <code>/settings/billing</code>. The workspace
          stays usable until the end of the period you&apos;ve paid for.
          After that the workspace is paused for 30 days, then deleted.
        </Section>

        <Section title="Uptime">
          We aim for 99.5% monthly uptime, excluding scheduled maintenance.
          We don&apos;t offer a refund SLA on the standard plans.
        </Section>

        <Section title="Liability">
          Juke CRM is provided as-is. To the extent permitted by law, our
          aggregate liability is capped at the amount you&apos;ve paid us
          over the previous 12 months.
        </Section>

        <Section title="Changes">
          If we change these terms in a way that affects you materially,
          we&apos;ll email you 30 days in advance.
        </Section>

        <Section title="Contact">
          Disputes: <a href="mailto:contact@jukecoding.be">contact@jukecoding.be</a>.
          Belgian law applies; courts of Brussels have jurisdiction.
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
