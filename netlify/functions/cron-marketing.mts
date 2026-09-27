import type { Config } from "@netlify/functions";

// Every 5 minutes: send the next campaign batch and advance nurture
// sequences. Scheduled functions only run on the published deploy. The work
// itself lives in the Next.js route /api/cron/marketing.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/marketing`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:marketing] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "*/5 * * * *",
};
