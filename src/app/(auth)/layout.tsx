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
        className="font-heading mb-8 text-xl font-semibold tracking-tight"
      >
        Juke CRM
      </Link>
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
