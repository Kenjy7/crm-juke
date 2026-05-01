import { z } from "zod";

export const ATTACHMENT_ENTITIES = [
  "company",
  "contact",
  "deal",
  "quote",
  "invoice",
] as const;

export const attachmentEntityEnum = z.enum(ATTACHMENT_ENTITIES);
export type AttachmentEntity = z.infer<typeof attachmentEntityEnum>;

export const idSchema = z.object({ id: z.uuid() });

export const downloadSchema = z.object({ id: z.uuid() });

// 25 MB hard limit on uploads. We could lift this with chunked uploads
// later, but for now keep things conservative.
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
