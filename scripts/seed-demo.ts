// Creates (or rebuilds) the demo user and its sample workspace. Needs
// NEXT_PUBLIC_DEMO_MODE=true plus NEXT_PUBLIC_DEMO_EMAIL and
// NEXT_PUBLIC_DEMO_PASSWORD in .env.local. Run with
//   pnpm db:seed-demo
import { resetDemoWorkspace } from "@/features/demo/reset";

resetDemoWorkspace()
  .then((report) => {
    console.log("Demo workspace ready:", report);
    process.exit(0);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
