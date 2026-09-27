"use client";

import { X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ALL = "__all__";

export function LeadsFilter({
  sources,
  forms,
}: {
  sources: string[];
  forms: { id: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const source = searchParams.get("source");
  const formId = searchParams.get("form");

  const setParam = (key: string, value: string | null) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!value || value === ALL) params.delete(key);
    else params.set(key, value);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const clear = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("source");
    params.delete("form");
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  if (sources.length === 0 && forms.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {sources.length > 0 && (
        <div className="w-full sm:max-w-3xs">
          <Select
            value={source ?? ALL}
            onValueChange={(v) => setParam("source", v ?? null)}
          >
            <SelectTrigger aria-label="Filter by source">
              <SelectValue placeholder="All sources" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All sources</SelectItem>
              {sources.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {forms.length > 0 && (
        <div className="w-full sm:max-w-3xs">
          <Select
            value={formId ?? ALL}
            onValueChange={(v) => setParam("form", v ?? null)}
          >
            <SelectTrigger aria-label="Filter by form">
              <SelectValue placeholder="All forms" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All forms</SelectItem>
              {forms.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      {(source || formId) && (
        <Button type="button" variant="ghost" size="sm" onClick={clear}>
          <X className="size-3.5" />
          Clear
        </Button>
      )}
    </div>
  );
}
