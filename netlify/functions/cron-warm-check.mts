import type { Config } from "@netlify/functions";

// Hourly, half an hour after the prospect searches: researches the most
// promising new prospects and scores how warm they are (daily limits in
// features/prospects/qualify.ts). Scheduled functions only run on the
// published deploy. The work itself lives in the Next.js route
// /api/cron/warm-check.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/warm-check`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:warm-check] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "45 * * * *",
};
