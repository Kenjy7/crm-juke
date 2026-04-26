import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const EXPORTS = [
  { href: "/api/export/companies", label: "Companies" },
  { href: "/api/export/contacts", label: "Contacts" },
  { href: "/api/export/deals", label: "Deals" },
  { href: "/api/export/quotes", label: "Quotes" },
] as const;

export function ExportCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Export</CardTitle>
        <CardDescription>
          Download your records as CSV. Excel-friendly UTF-8 with BOM.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-2 sm:grid-cols-2">
          {EXPORTS.map((e) => (
            <Button
              key={e.href}
              variant="outline"
              size="sm"
              render={
                <a href={e.href} download>
                  <Download className="size-4" />
                  {e.label}
                </a>
              }
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
