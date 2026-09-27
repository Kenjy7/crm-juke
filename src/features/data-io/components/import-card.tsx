"use client";

import { Upload } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  importCompaniesAction,
  importContactsAction,
} from "@/features/data-io/actions";
import type { ImportResult } from "@/features/data-io/schemas";
import { parseCsv } from "@/lib/csv/parse";

type Entity = "companies" | "contacts" | "leads";

const HEADER_HINTS: Record<Entity, string> = {
  companies:
    "Required: name. Optional: industry, website, vat_number, address_line1, address_line2, postal_code, city, country, notes.",
  contacts:
    "Required: first_name (or full name in 'name'). Optional: last_name, email, phone, role, company, address_line1, address_line2, postal_code, city, country.",
  leads:
    "Same columns as contacts, plus optional status (new, contacted, qualified, unqualified, customer — default new) and source (default 'CSV import'). Emails already in the CRM are put on the leads board instead of duplicated; unknown companies are created.",
};

export function ImportCard() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [entity, setEntity] = useState<Entity>("companies");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [filename, setFilename] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const companies = useAction(importCompaniesAction, {
    onSuccess({ data }) {
      if (data) {
        setResult(data);
        toast.success(`Imported ${data.inserted} companies`);
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const contacts = useAction(importContactsAction, {
    onSuccess({ data }) {
      if (data) {
        setResult(data);
        toast.success(
          data.updated
            ? `Imported ${data.inserted} leads, ${data.updated} existing contacts marked as lead`
            : `Imported ${data.inserted} ${entity === "leads" ? "leads" : "contacts"}`,
        );
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isExecuting = companies.isExecuting || contacts.isExecuting;

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseCsv(text);
      if (parsed.headers.length === 0 || parsed.rows.length === 0) {
        toast.error("That file looks empty.");
        return;
      }
      setHeaders(parsed.headers);
      setRows(parsed.rows);
      setFilename(file.name);
      setResult(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to read file");
    }
  };

  const reset = () => {
    setHeaders([]);
    setRows([]);
    setFilename(null);
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const runImport = () => {
    if (rows.length === 0) return;
    if (entity === "companies") companies.execute({ rows });
    else contacts.execute({ rows, asLeads: entity === "leads" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Import</CardTitle>
        <CardDescription>
          Upload a CSV exported from another CRM or spreadsheet. Comma or
          semicolon delimiters both work.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[12rem_1fr]">
            <Field>
              <FieldLabel htmlFor="entity">Import into</FieldLabel>
              <Select
                value={entity}
                onValueChange={(v) => {
                  setEntity((v as Entity) ?? "companies");
                  setResult(null);
                }}
              >
                <SelectTrigger id="entity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="companies">Companies</SelectItem>
                  <SelectItem value="contacts">Contacts</SelectItem>
                  <SelectItem value="leads">Leads</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="csvFile">CSV file</FieldLabel>
              <input
                ref={fileRef}
                id="csvFile"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onFile(f);
                }}
                className="file:bg-muted file:text-foreground hover:file:bg-muted/80 block w-full text-sm file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:px-3 file:py-1.5 file:text-sm"
              />
            </Field>
          </div>

          <p className="text-muted-foreground text-xs">
            {HEADER_HINTS[entity]}
          </p>

          {filename && rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm">
                  <span className="font-medium">{filename}</span>{" "}
                  <span className="text-muted-foreground">
                    — {rows.length} {rows.length === 1 ? "row" : "rows"} ·{" "}
                    {headers.length} columns
                  </span>
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={reset}
                  disabled={isExecuting}
                >
                  Clear
                </Button>
              </div>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      {headers.map((h) => (
                        <th
                          key={h}
                          className="text-muted-foreground px-2 py-1.5 text-left font-medium"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 5).map((row, i) => (
                      <tr key={i} className="border-border/60 border-t">
                        {headers.map((h) => (
                          <td
                            key={h}
                            className="max-w-xs truncate px-2 py-1.5"
                          >
                            {row[h] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > 5 && (
                  <p className="text-muted-foreground bg-muted/30 px-2 py-1.5 text-center text-xs">
                    + {rows.length - 5} more rows
                  </p>
                )}
              </div>

              <div className="flex justify-end">
                <Button
                  type="button"
                  onClick={runImport}
                  disabled={isExecuting}
                >
                  <Upload className="size-4" />
                  {isExecuting ? "Importing…" : `Import ${rows.length} rows`}
                </Button>
              </div>
            </div>
          )}

          {result && (
            <div className="bg-muted/30 space-y-2 rounded-md border p-3 text-sm">
              <p>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                  {result.inserted} inserted
                </span>
                {!!result.updated && (
                  <span className="text-muted-foreground">
                    {" · "}
                    {result.updated} existing contacts marked as lead
                  </span>
                )}
                {result.skipped > 0 && (
                  <span className="text-muted-foreground">
                    {" · "}
                    <span className="text-amber-600 dark:text-amber-400">
                      {result.skipped} skipped
                    </span>
                  </span>
                )}
              </p>
              {result.errors.length > 0 && (
                <details>
                  <summary className="text-muted-foreground cursor-pointer text-xs">
                    Show errors ({result.errors.length})
                  </summary>
                  <ul className="text-muted-foreground mt-2 space-y-0.5 text-xs">
                    {result.errors.slice(0, 50).map((e, i) => (
                      <li key={i}>
                        Row {e.row}: {e.reason}
                      </li>
                    ))}
                    {result.errors.length > 50 && (
                      <li>… and {result.errors.length - 50} more</li>
                    )}
                  </ul>
                </details>
              )}
            </div>
          )}
        </FieldGroup>
      </CardContent>
    </Card>
  );
}
