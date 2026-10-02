import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UnsubscribePanel } from "@/features/marketing/components/unsubscribe-panel";
import { findContactByUnsubscribeToken } from "@/features/marketing/unsubscribe";

export const dynamic = "force-dynamic";

// Public unsubscribe page, linked from the footer of every campaign and
// nurture mail. The token in the URL is the only thing identifying the
// contact — no login, and nothing about them is shown beyond their own
// address.
export default async function UnsubscribePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ r?: string; l?: string }>;
}) {
  const { token } = await params;
  const { r, l } = await searchParams;
  const lang = l === "nl" ? "nl" : "en";

  const contact = await findContactByUnsubscribeToken(token);
  if (!contact) notFound();

  // The campaign the link came from, when it looks like an id at all.
  const recipientId =
    r && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(r)
      ? r
      : null;

  return (
    <div className="bg-muted/20 min-h-screen py-12">
      <div className="mx-auto max-w-md px-4">
        <Card>
          <CardHeader>
            <CardTitle>{lang === "nl" ? "Afmelden" : "Email preferences"}</CardTitle>
            <CardDescription>
              {lang === "nl" ? "Beheer welke mails je van ons krijgt." : "Manage what we send you."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UnsubscribePanel
              token={token}
              recipientId={recipientId}
              email={contact.email}
              alreadyOptedOut={contact.optOutAt !== null}
              lang={lang}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
