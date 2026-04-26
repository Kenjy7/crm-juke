import { CheckCircle2, FileText, MinusCircle } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { peppolReadiness } from "@/features/companies/peppol";
import type { Company } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

export function PeppolStatus({ company }: { company: Company }) {
  const check = peppolReadiness(company);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="inline-flex items-center gap-2">
            <FileText className="size-4" />
            Peppol readiness
          </span>
          {check.ready ? (
            <span className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium">
              <CheckCircle2 className="size-3" />
              Ready
            </span>
          ) : (
            <span className="bg-amber-500/10 text-amber-700 dark:text-amber-400 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium">
              <MinusCircle className="size-3" />
              {check.missing.length} missing
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        {check.ready ? (
          <p className="text-muted-foreground">
            All required fields are filled. Once Peppol e-invoicing rolls out
            in 2026, this company can be billed without manual data entry.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground mb-3">
              Add these fields so this company is ready for Peppol e-invoicing:
            </p>
            <ul className="space-y-1.5">
              {check.missing.map((m) => (
                <li
                  key={m.field}
                  className="flex items-center gap-2 text-sm"
                >
                  <span className="bg-amber-500/15 text-amber-700 dark:text-amber-400 size-1.5 rounded-full" />
                  {m.label}
                </li>
              ))}
            </ul>
            <ul className={cn("mt-4 space-y-1.5", check.satisfied.length === 0 && "hidden")}>
              {check.satisfied.map((s) => (
                <li
                  key={s.label}
                  className="text-muted-foreground flex items-center gap-2 text-xs"
                >
                  <CheckCircle2 className="text-emerald-600 dark:text-emerald-500 size-3" />
                  {s.label}
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
