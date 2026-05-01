"use client";

import { Sparkles } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { enrichCompanyAction } from "@/features/companies/actions";

export function CompanyEnrichButton({
  companyId,
  apolloConfigured,
}: {
  companyId: string;
  apolloConfigured: boolean;
}) {
  const { execute, isExecuting } = useAction(enrichCompanyAction, {
    onSuccess({ data }) {
      const filled = data?.filled ?? [];
      if (filled.length === 0) {
        toast("Nothing new to add — your data is already complete.");
      } else {
        toast.success(
          `Filled ${filled.length} field${filled.length === 1 ? "" : "s"}: ${filled.join(", ")}`,
        );
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={!apolloConfigured || isExecuting}
      onClick={() => execute({ id: companyId })}
      title={
        apolloConfigured
          ? undefined
          : "Set APOLLO_API_KEY in .env.local to enable"
      }
    >
      <Sparkles className="size-4" />
      {isExecuting ? "Enriching…" : "Enrich"}
    </Button>
  );
}
