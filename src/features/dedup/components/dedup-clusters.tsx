"use client";

import { ArrowRight, Merge } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  mergeCompaniesAction,
  mergeContactsAction,
} from "@/features/dedup/actions";

type ContactCluster = {
  email: string;
  contacts: {
    id: string;
    firstName: string;
    lastName: string | null;
    email: string | null;
    phone: string | null;
    companyId: string | null;
    createdAt: Date;
  }[];
};

type CompanyCluster = {
  key: string;
  companies: {
    id: string;
    name: string;
    vatNumber: string | null;
    country: string | null;
    website: string | null;
    createdAt: Date;
  }[];
};

export function ContactDedupClusters({
  clusters,
}: {
  clusters: ContactCluster[];
}) {
  if (clusters.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No duplicate contacts found.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {clusters.map((c) => (
        <ContactClusterCard key={c.email} cluster={c} />
      ))}
    </div>
  );
}

function ContactClusterCard({ cluster }: { cluster: ContactCluster }) {
  const sorted = [...cluster.contacts].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const [primaryId, setPrimaryId] = useState(sorted[0]?.id ?? "");

  const merge = useAction(mergeContactsAction, {
    onSuccess({ data }) {
      toast.success(`Merged ${data?.mergedCount ?? 0} contacts`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const duplicateIds = sorted.map((c) => c.id).filter((id) => id !== primaryId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{cluster.email}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-border/60 divide-y rounded-md border">
          {sorted.map((c) => {
            const fullName =
              [c.firstName, c.lastName].filter(Boolean).join(" ") ||
              c.email ||
              c.id.slice(0, 8);
            const isPrimary = c.id === primaryId;
            return (
              <li
                key={c.id}
                className={
                  "flex items-center gap-3 px-3 py-2 text-sm " +
                  (isPrimary ? "bg-emerald-50 dark:bg-emerald-950/30" : "")
                }
              >
                <input
                  type="radio"
                  name={`primary-${cluster.email}`}
                  checked={isPrimary}
                  onChange={() => setPrimaryId(c.id)}
                  className="size-4"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/contacts/${c.id}`}
                    className="font-medium hover:underline"
                  >
                    {fullName}
                  </Link>
                  {c.phone && (
                    <p className="text-muted-foreground text-xs">{c.phone}</p>
                  )}
                </div>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {c.createdAt.toISOString().slice(0, 10)}
                </span>
                {isPrimary && (
                  <span className="text-emerald-700 dark:text-emerald-400 text-xs font-medium">
                    Primary
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={merge.isExecuting || duplicateIds.length === 0}
            onClick={() => {
              if (
                confirm(
                  `Merge ${duplicateIds.length} duplicates into the primary? Soft-deleted records can be restored from Trash.`,
                )
              ) {
                merge.execute({ primaryId, duplicateIds });
              }
            }}
          >
            <Merge className="size-4" />
            Merge {duplicateIds.length} into primary
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function CompanyDedupClusters({
  clusters,
}: {
  clusters: CompanyCluster[];
}) {
  if (clusters.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No duplicate companies found.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {clusters.map((c) => (
        <CompanyClusterCard key={c.key} cluster={c} />
      ))}
    </div>
  );
}

function CompanyClusterCard({ cluster }: { cluster: CompanyCluster }) {
  const sorted = [...cluster.companies].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const [primaryId, setPrimaryId] = useState(sorted[0]?.id ?? "");

  const merge = useAction(mergeCompaniesAction, {
    onSuccess({ data }) {
      toast.success(`Merged ${data?.mergedCount ?? 0} companies`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const duplicateIds = sorted.map((c) => c.id).filter((id) => id !== primaryId);
  const label = cluster.key.startsWith("vat:")
    ? cluster.key.slice(4)
    : cluster.key.slice(5);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-mono text-sm">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-border/60 divide-y rounded-md border">
          {sorted.map((c) => {
            const isPrimary = c.id === primaryId;
            return (
              <li
                key={c.id}
                className={
                  "flex items-center gap-3 px-3 py-2 text-sm " +
                  (isPrimary ? "bg-emerald-50 dark:bg-emerald-950/30" : "")
                }
              >
                <input
                  type="radio"
                  name={`primary-${cluster.key}`}
                  checked={isPrimary}
                  onChange={() => setPrimaryId(c.id)}
                  className="size-4"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/companies/${c.id}`}
                    className="font-medium hover:underline"
                  >
                    {c.name}
                  </Link>
                  {(c.vatNumber || c.country) && (
                    <p className="text-muted-foreground text-xs">
                      {c.vatNumber} {c.country && `· ${c.country}`}
                    </p>
                  )}
                </div>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {c.createdAt.toISOString().slice(0, 10)}
                </span>
                {isPrimary && (
                  <span className="text-emerald-700 dark:text-emerald-400 text-xs font-medium">
                    Primary
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <div className="flex justify-end">
          <Button
            size="sm"
            disabled={merge.isExecuting || duplicateIds.length === 0}
            onClick={() => {
              if (
                confirm(
                  `Merge ${duplicateIds.length} duplicates into the primary? Soft-deleted records can be restored from Trash.`,
                )
              ) {
                merge.execute({ primaryId, duplicateIds });
              }
            }}
          >
            <Merge className="size-4" />
            Merge {duplicateIds.length} into primary
            <ArrowRight className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
