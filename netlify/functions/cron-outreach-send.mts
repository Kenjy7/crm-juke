import type { Config } from "@netlify/functions";

// Every minute: drafts outreach follow-ups that came due (for approval) and
// sends at most one approved mail per workspace, inside the send window and
// after the six send checks (features/outreach/queue.ts). The spacing of 2
// to 8 minutes between mails is kept in the database, so a run that finds
// it too early does nothing. Scheduled functions only run on the published
// deploy. The work itself lives in the Next.js route /api/cron/outreach-send.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/outreach-send`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:outreach-send] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "* * * * *",
};
