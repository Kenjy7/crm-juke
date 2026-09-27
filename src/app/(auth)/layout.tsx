import Link from "next/link";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-muted/30 flex min-h-svh flex-col items-center justify-center p-6">
      <Link
        href="/"
        className="mb-8 flex items-baseline gap-1.5 text-xl tracking-tight"
      >
        <span className="wordmark text-2xl">juke</span>
        <span className="text-muted-foreground font-medium">CRM</span>
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
