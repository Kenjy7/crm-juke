"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createTemplateAction,
  deleteTemplateAction,
  updateTemplateAction,
} from "@/features/line-item-templates/actions";
import type { LineItemTemplate } from "@/lib/db/schema";
import { centsToInput, formatCents } from "@/lib/format";

type EditorState =
  | { mode: "create" }
  | { mode: "edit"; template: LineItemTemplate }
  | null;

export function TemplateManager({
  templates,
}: {
  templates: LineItemTemplate[];
}) {
  const [editor, setEditor] = useState<EditorState>(null);

  const remove = useAction(deleteTemplateAction, {
    onSuccess() {
      toast.success("Template deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Line item templates</CardTitle>
            <CardDescription>
              Save your standing offerings (day rate, retainer, audit) and
              insert them into quotes &amp; invoices in one click.
            </CardDescription>
          </div>
          <Button onClick={() => setEditor({ mode: "create" })}>
            <Plus className="size-4" />
            New template
          </Button>
        </CardHeader>
        <CardContent>
          {templates.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No templates yet. Save the first one to speed up future quotes.
            </p>
          ) : (
            <div className="rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="text-right">Qty</TableHead>
                    <TableHead className="text-right">Unit price</TableHead>
                    <TableHead className="text-right">VAT</TableHead>
                    <TableHead className="w-20" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.name}</TableCell>
                      <TableCell className="text-muted-foreground max-w-md truncate">
                        {t.description}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {Number(t.defaultQuantity)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatCents(t.defaultUnitPriceCents)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {Number(t.defaultVatRate)}%
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditor({ mode: "edit", template: t })
                          }
                          aria-label="Edit"
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-muted-foreground hover:text-destructive"
                          disabled={remove.isExecuting}
                          aria-label="Delete"
                          onClick={() => {
                            if (confirm(`Delete "${t.name}"?`)) {
                              remove.execute({ id: t.id });
                            }
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <TemplateDialog state={editor} onClose={() => setEditor(null)} />
    </div>
  );
}

function TemplateDialog({
  state,
  onClose,
}: {
  state: EditorState;
  onClose: () => void;
}) {
  const isOpen = state !== null;
  const isEdit = state?.mode === "edit";
  const t = isEdit ? state.template : null;

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0.00");
  const [vatRate, setVatRate] = useState("21");

  // Reset state when opening.
  const stateKey = state
    ? state.mode === "edit"
      ? state.template.id
      : "new"
    : null;
  const [initialKey, setInitialKey] = useState<string | null>(null);
  if (stateKey !== initialKey) {
    setInitialKey(stateKey);
    if (state?.mode === "edit") {
      const tpl = state.template;
      setName(tpl.name);
      setDescription(tpl.description);
      setQuantity(String(Number(tpl.defaultQuantity)));
      setUnitPrice(centsToInput(tpl.defaultUnitPriceCents));
      setVatRate(String(Number(tpl.defaultVatRate)));
    } else if (state?.mode === "create") {
      setName("");
      setDescription("");
      setQuantity("1");
      setUnitPrice("0.00");
      setVatRate("21");
    }
  }

  const create = useAction(createTemplateAction, {
    onSuccess() {
      toast.success("Template saved");
      onClose();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateTemplateAction, {
    onSuccess() {
      toast.success("Template updated");
      onClose();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const submit = () => {
    const values = {
      name,
      description,
      defaultQuantity: quantity,
      defaultUnitPrice: unitPrice,
      defaultVatRate: vatRate,
    };
    if (isEdit && t) update.execute({ ...values, id: t.id });
    else create.execute(values);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(o) => (o ? null : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit template" : "New template"}</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="tpl-name">Name *</FieldLabel>
            <Input
              id="tpl-name"
              autoFocus
              placeholder="Senior dev — day rate"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <FieldError>
              {create.result?.validationErrors?.fieldErrors?.name?.[0] ?? null}
            </FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="tpl-description">Description *</FieldLabel>
            <Textarea
              id="tpl-description"
              rows={2}
              placeholder="As shown on the quote/invoice line"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field>
              <FieldLabel htmlFor="tpl-qty">Qty</FieldLabel>
              <Input
                id="tpl-qty"
                inputMode="decimal"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="tpl-price">Unit price</FieldLabel>
              <Input
                id="tpl-price"
                inputMode="decimal"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="tpl-vat">VAT %</FieldLabel>
              <Input
                id="tpl-vat"
                inputMode="decimal"
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
              />
            </Field>
          </div>
        </FieldGroup>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            onClick={submit}
            disabled={isPending || !name.trim() || !description.trim()}
          >
            {isPending ? "Saving…" : isEdit ? "Save changes" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

