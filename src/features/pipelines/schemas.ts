import { z } from "zod";

export const PIPELINE_STAGE_KINDS = ["open", "won", "lost"] as const;
export const STAGE_COLORS = [
  "zinc",
  "blue",
  "amber",
  "emerald",
  "rose",
  "violet",
  "cyan",
  "fuchsia",
] as const;

export const stageKindEnum = z.enum(PIPELINE_STAGE_KINDS);
export type StageKind = z.infer<typeof stageKindEnum>;

export const stageColorEnum = z.enum(STAGE_COLORS);
export type StageColor = z.infer<typeof stageColorEnum>;

export const createPipelineSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  isDefault: z.boolean(),
});

export const updatePipelineSchema = createPipelineSchema.extend({
  id: z.uuid(),
});

export const createStageSchema = z.object({
  pipelineId: z.uuid(),
  name: z.string().trim().min(1, "Required").max(60),
  kind: stageKindEnum,
  color: stageColorEnum,
  probability: z.number().int().min(0).max(100),
  position: z.number().int().min(0).max(100),
});

export const updateStageSchema = createStageSchema.extend({
  id: z.uuid(),
});

export const reorderStagesSchema = z.object({
  pipelineId: z.uuid(),
  ids: z.array(z.uuid()).min(1).max(50),
});

export const idSchema = z.object({ id: z.uuid() });

export type CreatePipelineValues = z.output<typeof createPipelineSchema>;
export type CreateStageValues = z.output<typeof createStageSchema>;
