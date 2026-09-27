"use client";

import { Download, Paperclip, Trash2, Upload } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deleteAttachmentAction,
  signAttachmentDownloadAction,
} from "@/features/attachments/actions";
import {
  ATTACHMENT_CATEGORIES,
  ATTACHMENT_CATEGORY_LABELS,
  type AttachmentCategory,
  type AttachmentEntity,
} from "@/features/attachments/schemas";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Attachment } from "@/lib/db/schema";

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentsCard({
  entity,
  entityId,
  attachments,
  storageConfigured,
}: {
  entity: AttachmentEntity;
  entityId: string;
  attachments: Attachment[];
  storageConfigured: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  // Files land in whichever drawer is selected when they're dropped.
  const [category, setCategory] = useState<AttachmentCategory>("other");
  const [, startTransition] = useTransition();

  const remove = useAction(deleteAttachmentAction, {
    onSuccess() {
      toast.success("File deleted");
      startTransition(() => router.refresh());
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const sign = useAction(signAttachmentDownloadAction, {
    onSuccess({ data }) {
      if (data?.url) window.open(data.url, "_blank", "noreferrer");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  async function uploadFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        fd.append("entity", entity);
        fd.append("entityId", entityId);
        fd.append("category", category);
        const res = await fetch("/api/attachments/upload", {
          method: "POST",
          body: fd,
        });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(data.error ?? `Upload failed (${res.status})`);
        }
      }
      toast.success(
        files.length === 1 ? "File uploaded" : `${files.length} files uploaded`,
      );
      startTransition(() => router.refresh());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2">
          <Paperclip className="size-4" />
          Documents
          <span className="text-muted-foreground text-xs font-normal">
            {attachments.length}
          </span>
        </CardTitle>
        <div className="flex items-center gap-2">
          <Select
            value={category}
            onValueChange={(v) => setCategory(v as AttachmentCategory)}
          >
            <SelectTrigger
              size="sm"
              className="w-[140px]"
              aria-label="Category"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ATTACHMENT_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {ATTACHMENT_CATEGORY_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            disabled={!storageConfigured || uploading}
            onClick={() => inputRef.current?.click()}
          >
            <Upload className="size-4" />
            {uploading ? "Uploading…" : "Upload"}
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => uploadFiles(e.currentTarget.files)}
        />
      </CardHeader>
      <CardContent>
        {!storageConfigured ? (
          <p className="text-muted-foreground text-sm">
            Set <code>SUPABASE_SECRET_KEY</code> and create an{" "}
            <code>attachments</code> bucket in Supabase to enable uploads.
          </p>
        ) : attachments.length === 0 ? (
          <p
            className="text-muted-foreground border-border/60 cursor-pointer rounded-md border-2 border-dashed p-6 text-center text-sm"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              uploadFiles(e.dataTransfer.files);
            }}
          >
            Drop files here or click to upload.
          </p>
        ) : (
          <ul
            className="divide-border/60 divide-y rounded-md border"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              uploadFiles(e.dataTransfer.files);
            }}
          >
            {attachments.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 px-3 py-2 text-sm"
              >
                <Paperclip className="text-muted-foreground size-4 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.fileName}</p>
                  <p className="text-muted-foreground text-xs">
                    {ATTACHMENT_CATEGORY_LABELS[a.category]} ·{" "}
                    {formatSize(a.sizeBytes)} ·{" "}
                    {a.createdAt.toISOString().slice(0, 10)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={sign.isExecuting}
                  onClick={() => sign.execute({ id: a.id })}
                  aria-label="Download"
                >
                  <Download className="size-4" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={remove.isExecuting}
                  onClick={() => {
                    if (confirm(`Delete "${a.fileName}"?`)) {
                      remove.execute({ id: a.id });
                    }
                  }}
                  aria-label="Delete"
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
