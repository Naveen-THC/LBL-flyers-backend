
import { z } from "zod";

import {
  flyerContentSchema,
} from "./flyer-content.schema";

export const flyerDraftParamsSchema = z.object({
  projectId: z.string().trim().min(1, "Project ID is required."),
  draftId: z.string().trim().min(1, "Draft ID is required."),
});

export const updateFlyerDraftSchema = flyerContentSchema
  .omit({
    status: true,
    reviewRequired: true,
  })
  .partial()
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    {
      message: "At least one flyer content field is required.",
    },
  );

export type UpdateFlyerDraftInput = z.infer<
  typeof updateFlyerDraftSchema
>;
