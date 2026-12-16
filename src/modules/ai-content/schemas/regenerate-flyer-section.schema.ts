
import { z } from "zod";

export const regenerateFlyerSectionParamsSchema = z.object({
  projectId: z.string().trim().min(1, "Project ID is required."),
  draftId: z.string().trim().min(1, "Draft ID is required."),
  sectionIndex: z.coerce
    .number()
    .int()
    .nonnegative("Section index must be zero or greater."),
});

export const regenerateFlyerSectionBodySchema = z.object({
  instruction: z.string().trim().max(
    1000,
    "Instruction cannot exceed 1000 characters.",
  ).optional(),
}).strict();

export type RegenerateFlyerSectionBody = z.infer<
  typeof regenerateFlyerSectionBodySchema
>;
