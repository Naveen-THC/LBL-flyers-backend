
import { z } from "zod";

export const assignFlyerAssetPageSchema = z.object({
  pageNumber: z
    .number()
    .int("Page number must be a whole number.")
    .min(1, "Page number must be at least 1.")
    .max(20, "Page number cannot exceed 20.")
    .nullable(),
});

export type AssignFlyerAssetPageInput = z.infer<
  typeof assignFlyerAssetPageSchema
>;

