import { EmailForm } from "@/features/settings/components/email-form";
import { PasswordForm } from "@/features/settings/components/password-form";
import { requireUser } from "@/lib/auth";

export default async function ProfileSettingsPage() {
  const user = await requireUser();
  return (
    <div className="flex flex-col gap-4">
      <EmailForm currentEmail={user.email ?? ""} />
      <PasswordForm />
    </div>
  );
}
