"use client";

import {
  Field,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/app/date-picker";
import type { CustomFieldDefinition } from "@/lib/db/schema";

type Value = string | number | boolean | null | undefined;

export function CustomFieldsSection({
  definitions,
  values,
  onChange,
  idPrefix = "cf-",
}: {
  definitions: CustomFieldDefinition[];
  values: Record<string, Value>;
  onChange: (key: string, value: Value) => void;
  idPrefix?: string;
}) {
  if (definitions.length === 0) return null;

  return (
    <FieldGroup>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        {definitions.map((d) => {
          const id = `${idPrefix}${d.key}`;
          const v = values[d.key];
          return (
            <Field key={d.id}>
              <FieldLabel htmlFor={id}>
                {d.label}
                {d.required && (
                  <span className="text-destructive ml-1">*</span>
                )}
              </FieldLabel>
              {d.type === "text" || d.type === "url" ? (
                <Input
                  id={id}
                  type={d.type === "url" ? "url" : "text"}
                  value={typeof v === "string" ? v : ""}
                  onChange={(e) => onChange(d.key, e.target.value)}
                />
              ) : d.type === "number" ? (
                <Input
                  id={id}
                  type="number"
                  inputMode="decimal"
                  value={typeof v === "number" ? String(v) : (typeof v === "string" ? v : "")}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") return onChange(d.key, null);
                    const n = Number(raw);
                    onChange(d.key, Number.isFinite(n) ? n : raw);
                  }}
                />
              ) : d.type === "date" ? (
                <DatePicker
                  id={id}
                  value={typeof v === "string" ? v : ""}
                  onChange={(s) => onChange(d.key, s || null)}
                />
              ) : d.type === "boolean" ? (
                <Checkbox
                  checked={v === true}
                  onCheckedChange={(checked) =>
                    onChange(d.key, checked === true)
                  }
                />
              ) : d.type === "select" ? (
                <Select
                  value={typeof v === "string" ? v : ""}
                  onValueChange={(val) => onChange(d.key, val || null)}
                >
                  <SelectTrigger id={id}>
                    <SelectValue placeholder="—" />
                  </SelectTrigger>
                  <SelectContent>
                    {d.options.map((opt) => (
                      <SelectItem key={opt} value={opt}>
                        {opt}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : null}
            </Field>
          );
        })}
      </div>
    </FieldGroup>
  );
}

export function CustomFieldsDisplay({
  definitions,
  values,
}: {
  definitions: CustomFieldDefinition[];
  values: Record<string, unknown>;
}) {
  const populated = definitions.filter(
    (d) => values[d.key] !== null && values[d.key] !== undefined && values[d.key] !== "",
  );
  if (populated.length === 0) return null;

  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-sm">
      {populated.map((d) => {
        const v = values[d.key];
        let display: React.ReactNode = String(v);
        if (d.type === "boolean") display = v ? "Yes" : "No";
        if (d.type === "url" && typeof v === "string")
          display = (
            <a href={v} target="_blank" rel="noreferrer" className="hover:underline">
              {v}
            </a>
          );
        return (
          <div key={d.id} className="flex flex-col">
            <dt className="text-muted-foreground text-xs">{d.label}</dt>
            <dd>{display}</dd>
          </div>
        );
      })}
    </dl>
  );
}
