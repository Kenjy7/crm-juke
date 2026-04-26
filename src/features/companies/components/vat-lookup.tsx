"use client";

import { CheckCircle2, ShieldCheck, ShieldX } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { lookupVatAction } from "@/features/companies/actions";
import { cn } from "@/lib/utils";

type Result =
  | {
      valid: true;
      countryCode: string;
      vatNumber: string;
      name: string | null;
      address: string | null;
    }
  | {
      valid: false;
    };

export function VatLookup({
  vat,
  onApplyName,
}: {
  vat: string;
  onApplyName: (name: string) => void;
}) {
  const [result, setResult] = useState<Result | null>(null);

  const action = useAction(lookupVatAction, {
    onSuccess({ data }) {
      if (!data) return;
      setResult(
        data.valid
          ? {
              valid: true,
              countryCode: data.countryCode,
              vatNumber: data.vatNumber,
              name: data.name,
              address: data.address,
            }
          : { valid: false },
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      setResult(null);
    },
  });

  const canVerify = vat.trim().length >= 4 && !action.isExecuting;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canVerify}
          onClick={() => {
            setResult(null);
            action.execute({ vat });
          }}
        >
          <ShieldCheck className="size-3.5" />
          {action.isExecuting ? "Verifying…" : "Verify with VIES"}
        </Button>
        {result?.valid === true && (
          <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 text-xs font-medium">
            <CheckCircle2 className="size-3.5" />
            Valid in VIES
          </span>
        )}
        {result?.valid === false && (
          <span className="text-rose-700 dark:text-rose-400 inline-flex items-center gap-1 text-xs font-medium">
            <ShieldX className="size-3.5" />
            Not registered
          </span>
        )}
      </div>

      {result?.valid === true && (result.name || result.address) && (
        <div
          className={cn(
            "bg-emerald-500/5 border-emerald-500/20 space-y-2 rounded-md border p-3 text-sm",
          )}
        >
          {result.name && (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-muted-foreground text-xs">
                  Registered name
                </div>
                <div className="truncate font-medium">{result.name}</div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => onApplyName(result.name!)}
              >
                Apply
              </Button>
            </div>
          )}
          {result.address && (
            <div>
              <div className="text-muted-foreground text-xs">
                Registered address
              </div>
              <div className="text-muted-foreground whitespace-pre-line text-xs">
                {result.address}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
