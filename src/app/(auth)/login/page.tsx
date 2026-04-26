import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SignInForm } from "@/features/auth/components/sign-in-form";

export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Sign in</CardTitle>
        <CardDescription>Sign in to your workspace to continue.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <SignInForm />
        <div className="text-muted-foreground flex justify-between text-sm">
          <Link href="/reset-password" className="hover:text-foreground">
            Forgot password?
          </Link>
          <Link href="/signup" className="hover:text-foreground">
            Create account
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}
