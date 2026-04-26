"use client";

import { X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  CompanyCombobox,
  type CompanyOption,
} from "@/features/companies/components/company-combobox";

export function ContactsFilter({
  companies,
  selectedCompanyId,
}: {
  companies: CompanyOption[];
  selectedCompanyId: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();

  const setCompany = (id: string | null) => {
    if (!id) {
      router.push(pathname);
    } else {
      const params = new URLSearchParams({ company: id });
      router.push(`${pathname}?${params.toString()}`);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <div className="w-full sm:max-w-xs">
        <CompanyCombobox
          companies={companies}
          value={selectedCompanyId}
          onChange={setCompany}
          placeholder="Filter by company…"
        />
      </div>
      {selectedCompanyId && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setCompany(null)}
        >
          <X className="size-3.5" />
          Clear
        </Button>
      )}
    </div>
  );
}
