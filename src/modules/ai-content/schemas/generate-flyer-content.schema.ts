
import { z } from "zod";

export const generateFlyerContentParamsSchema = z.object({
  projectId: z.string().trim().min(1, "Project ID is required."),
});

export type GenerateFlyerContentParams = z.infer<
  typeof generateFlyerContentParamsSchema
>;
