import type { Config } from "@netlify/functions";

// Resets the public demo workspace every night at 3:00 UTC. The route is a
// no-op unless NEXT_PUBLIC_DEMO_MODE is "true", so this is harmless on a
// self-hosted deploy. The work lives in /api/cron/demo-reset.
const run = async () => {
  const res = await fetch(`${Netlify.env.get("URL")}/api/cron/demo-reset`, {
    method: "POST",
    headers: { Authorization: `Bearer ${Netlify.env.get("CRON_SECRET")}` },
  });
  if (!res.ok) {
    console.error(`[cron:demo-reset] ${res.status} ${await res.text()}`);
  }
};

export default run;

export const config: Config = {
  schedule: "0 3 * * *",
};
