import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SignInForm } from "@/features/auth/components/sign-in-form";
import { demoCredentials, GITHUB_URL, isDemoMode } from "@/lib/demo";

export default function LoginPage() {
  const demo = demoCredentials();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>
          Sign in to your workspace to continue.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SignInForm demo={demo} />
        <div className="text-muted-foreground flex justify-between text-sm">
          <Link href="/reset-password" className="hover:text-foreground">
            Forgot password?
          </Link>
          {isDemoMode() ? (
            <a href={GITHUB_URL} className="hover:text-foreground">
              Self-host on GitHub
            </a>
          ) : (
            <Link href="/signup" className="hover:text-foreground">
              Create account
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
