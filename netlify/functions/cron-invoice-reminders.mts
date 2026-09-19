import type { Config } from "@netlify/functions";

// Daily 08:00 UTC: payment reminders for overdue invoices.
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/invoice-reminders.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/invoice-reminders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:invoice-reminders] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "0 8 * * *",
};
