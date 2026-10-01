import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { requireWorkspace } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  attachments,
  companies,
  contacts,
  deals,
  invoices,
  quotes,
} from "@/lib/db/schema";
import {
  ATTACHMENTS_BUCKET,
  getAdminSupabase,
  isStorageConfigured,
} from "@/lib/supabase/admin";
import {
  ATTACHMENT_CATEGORIES,
  ATTACHMENT_ENTITIES,
  type AttachmentCategory,
  type AttachmentEntity,
  MAX_UPLOAD_BYTES,
} from "@/features/attachments/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ENTITIES = new Set<string>(ATTACHMENT_ENTITIES);
const CATEGORIES = new Set<string>(ATTACHMENT_CATEGORIES);

async function entityBelongsToWorkspace(
  entity: AttachmentEntity,
  entityId: string,
  workspaceId: string,
): Promise<boolean> {
  const tables = {
    company: companies,
    contact: contacts,
    deal: deals,
    quote: quotes,
    invoice: invoices,
  } as const;
  const table = tables[entity];
  const [r] = await db
    .select({ id: table.id })
    .from(table)
    .where(and(eq(table.id, entityId), eq(table.workspaceId, workspaceId)))
    .limit(1);
  return !!r;
}

export async function POST(req: Request) {
  if (!isStorageConfigured()) {
    return NextResponse.json(
      { error: "Storage is not configured" },
      { status: 503 },
    );
  }

  let session: Awaited<ReturnType<typeof requireWorkspace>>;
  try {
    session = await requireWorkspace();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.role === "viewer") {
    return NextResponse.json(
      { error: "Your role is read-only" },
      { status: 403 },
    );
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = form.get("file");
  const entity = String(form.get("entity") ?? "");
  const entityId = String(form.get("entityId") ?? "");
  const rawCategory = String(form.get("category") ?? "other");
  const category: AttachmentCategory = CATEGORIES.has(rawCategory)
    ? (rawCategory as AttachmentCategory)
    : "other";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: "File is empty" }, { status: 400 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: `File exceeds ${MAX_UPLOAD_BYTES} bytes` },
      { status: 413 },
    );
  }
  if (!ENTITIES.has(entity)) {
    return NextResponse.json({ error: "Invalid entity" }, { status: 400 });
  }
  if (!/^[0-9a-f-]{36}$/i.test(entityId)) {
    return NextResponse.json({ error: "Invalid entity id" }, { status: 400 });
  }

  // Verify the target entity actually exists in the caller's workspace.
  // Without this check a member could attach files to a UUID belonging to
  // another workspace by spoofing the entityId field.
  const ownsEntity = await entityBelongsToWorkspace(
    entity as AttachmentEntity,
    entityId,
    session.workspaceId,
  );
  if (!ownsEntity) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Storage path: workspace/<id>/<entity>/<entityId>/<uuid>-<safeName>
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 200);
  const objectId = crypto.randomUUID();
  const storagePath = `${session.workspaceId}/${entity}/${entityId}/${objectId}-${safeName}`;

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const supabase = getAdminSupabase();
  const upload = await supabase.storage
    .from(ATTACHMENTS_BUCKET)
    .upload(storagePath, buffer, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });

  if (upload.error) {
    console.error("[attachments upload]", upload.error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }

  const [row] = await db
    .insert(attachments)
    .values({
      workspaceId: session.workspaceId,
      entity: entity as AttachmentEntity,
      entityId,
      fileName: file.name,
      category,
      mimeType: file.type || null,
      sizeBytes: file.size,
      storagePath,
      uploadedById: session.userId,
    })
    .returning({ id: attachments.id });

  if (!row) {
    // Storage uploaded but DB insert failed — best-effort cleanup.
    await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .remove([storagePath])
      .catch(() => {});
    return NextResponse.json(
      { error: "Failed to record upload" },
      { status: 500 },
    );
  }

  return NextResponse.json({ id: row.id, fileName: file.name });
}
