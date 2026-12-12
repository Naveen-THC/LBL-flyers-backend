
import { z } from "zod";

export const flyerDraftVersionParamsSchema = z.object({
  projectId: z.string().trim().min(1),
  draftId: z.string().trim().min(1),
  versionId: z.string().trim().min(1),
});

export const flyerDraftVersionsParamsSchema = z.object({
  projectId: z.string().trim().min(1),
  draftId: z.string().trim().min(1),
});

export type FlyerDraftVersionParams = z.infer<
  typeof flyerDraftVersionParamsSchema
>;
