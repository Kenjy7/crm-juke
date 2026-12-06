import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { SignUpForm } from "@/features/auth/components/sign-up-form";
import { GITHUB_URL, isDemoMode } from "@/lib/demo";

export default function SignUpPage() {
  if (isDemoMode()) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Signups are off in the demo</CardTitle>
          <CardDescription>
            Use the shared demo account, or run your own copy: the CRM is open
            source and free to self-host.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Link href="/login" className={buttonVariants()}>
            Sign in as demo user
          </Link>
          <a
            href={GITHUB_URL}
            className={buttonVariants({ variant: "outline" })}
          >
            Self-host on GitHub
          </a>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
        <CardDescription>
          Set up your workspace to start managing your sales pipeline.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SignUpForm />
        <p className="text-muted-foreground text-center text-sm">
          Already have an account?{" "}
          <Link href="/login" className="text-foreground hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
