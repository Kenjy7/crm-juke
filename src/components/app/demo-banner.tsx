import { FEEDBACK_URL, GITHUB_URL, isDemoMode } from "@/lib/demo";

// Thin bar above the app in the public demo. Renders nothing elsewhere.
export function DemoBanner() {
  if (!isDemoMode()) return null;
  return (
    <div className="bg-primary text-primary-foreground flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-1.5 text-center text-xs">
      <span>Public demo: shared sample data that resets every night.</span>
      <a
        href={GITHUB_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline underline-offset-2"
      >
        Self-host it
      </a>
      <a
        href={FEEDBACK_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline underline-offset-2"
      >
        Give feedback
      </a>
    </div>
  );
}
