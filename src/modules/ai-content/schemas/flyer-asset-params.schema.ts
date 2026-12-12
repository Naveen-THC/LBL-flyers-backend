
import { z } from "zod";

export const flyerAssetParamsSchema = z.object({
  projectId: z.string().trim().min(1, "Project ID is required."),
  draftId: z.string().trim().min(1, "Draft ID is required."),
  assetId: z.string().trim().min(1, "Asset ID is required."),
});
