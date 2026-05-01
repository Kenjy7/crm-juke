import { notFound } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LeadFormRenderer } from "@/features/lead-forms/components/lead-form-renderer";
import { getLeadFormBySlug } from "@/features/lead-forms/queries";

export const dynamic = "force-dynamic";

export default async function HostedLeadFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const form = await getLeadFormBySlug(slug);
  if (!form) notFound();

  return (
    <div className="bg-muted/20 min-h-screen py-12">
      <div className="mx-auto max-w-md px-4">
        <Card>
          <CardHeader>
            <CardTitle>{form.name}</CardTitle>
            {form.description && (
              <CardDescription>{form.description}</CardDescription>
            )}
          </CardHeader>
          <CardContent>
            <LeadFormRenderer
              slug={form.slug}
              fields={form.fields}
              successMessage={form.successMessage}
              redirectUrl={form.redirectUrl}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
