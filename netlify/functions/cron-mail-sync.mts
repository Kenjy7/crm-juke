import type { Config } from "@netlify/functions";

// Every 5 minutes: sync connected Outlook mailboxes (and pick up answers to
// outreach quickly, so a follow-up never goes out after someone replied).
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/mail-sync.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/mail-sync`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:mail-sync] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "*/5 * * * *",
};
