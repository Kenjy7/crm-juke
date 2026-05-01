import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { env } from "@/env";
import { LeadFormDialog } from "@/features/lead-forms/components/lead-form-dialog";
import {
  getLeadForm,
  listSubmissionsFor,
} from "@/features/lead-forms/queries";

const STATUS_VARIANT: Record<
  string,
  "default" | "outline" | "secondary" | "destructive"
> = {
  processed: "default",
  received: "outline",
  spam: "secondary",
  failed: "destructive",
};

export default async function FormDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const form = await getLeadForm(id);
  if (!form) notFound();

  const submissions = await listSubmissionsFor(form.id);
  const hostedUrl = `${env.NEXT_PUBLIC_APP_URL}/f/${form.slug}`;
  const submitUrl = `${env.NEXT_PUBLIC_APP_URL}/api/forms/${form.slug}/submit`;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/settings/forms" />}
        >
          <ArrowLeft className="size-4" />
          All forms
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">
              {form.name}
            </h1>
            <div className="text-muted-foreground mt-1 flex items-center gap-2 text-sm">
              <code>{form.slug}</code>
              <Badge variant={form.enabled ? "default" : "outline"}>
                {form.enabled ? "Live" : "Paused"}
              </Badge>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              render={
                <a href={hostedUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="size-4" />
                  Open
                </a>
              }
            />
            <LeadFormDialog mode="edit" form={form}>
              <Button variant="outline" size="sm">
                Edit
              </Button>
            </LeadFormDialog>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Hosted URL</CardTitle>
          </CardHeader>
          <CardContent>
            <code className="bg-muted/40 block break-all rounded px-2 py-1.5 text-xs">
              {hostedUrl}
            </code>
            <p className="text-muted-foreground mt-2 text-xs">
              Share this link directly, or embed the form in an iframe.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">POST endpoint</CardTitle>
          </CardHeader>
          <CardContent>
            <code className="bg-muted/40 block break-all rounded px-2 py-1.5 text-xs">
              {submitUrl}
            </code>
            <p className="text-muted-foreground mt-2 text-xs">
              JSON or form-encoded body. Field names match the field keys
              you configured.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Submissions ({submissions.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {submissions.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No submissions yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-muted-foreground text-xs">
                  <tr className="text-left">
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Email</th>
                    <th className="px-3 py-2 font-medium">Contact</th>
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((s) => (
                    <tr key={s.id} className="border-border/60 border-t">
                      <td className="px-3 py-2 tabular-nums">
                        {s.createdAt.toISOString().slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="px-3 py-2">
                        <Badge
                          variant={STATUS_VARIANT[s.status] ?? "outline"}
                        >
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 truncate">
                        {s.payload?.email ?? "—"}
                      </td>
                      <td className="px-3 py-2">
                        {s.contactId ? (
                          <Link
                            href={`/contacts/${s.contactId}`}
                            className="hover:underline"
                          >
                            View
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
