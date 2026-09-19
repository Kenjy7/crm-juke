import type { Config } from "@netlify/functions";

// Daily 06:00 UTC: generate invoices from recurring schedules.
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/recurring-invoices.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/recurring-invoices`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:recurring-invoices] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "0 6 * * *",
};
