import type { Config } from "@netlify/functions";

// Sundays 03:00 UTC: permanently delete old trashed records.
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/purge-trash.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/purge-trash`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:purge-trash] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "0 3 * * 0",
};
