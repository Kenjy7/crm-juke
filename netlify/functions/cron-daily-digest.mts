import type { Config } from "@netlify/functions";

// The daily outreach digest. Fires at 6:00 and 7:00 UTC on weekdays; the
// route itself only sends in the 8 o'clock hour Brussels time (so exactly
// one of the two lands, summer and winter) and at most once a day.
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/daily-digest.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/daily-digest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:daily-digest] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "0 6,7 * * 1-5",
};
