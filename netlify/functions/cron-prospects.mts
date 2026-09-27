import type { Config } from "@netlify/functions";

// Hourly: prospect searches (Google Maps, KBO). Each search starts a new
// round once a week; the hourly tick lets a large KBO scan continue in
// slices that fit a function's time limit.
// Scheduled functions only run on the published deploy. The work itself
// lives in the Next.js route /api/cron/prospects.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/prospects`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:prospects] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "15 * * * *",
};
