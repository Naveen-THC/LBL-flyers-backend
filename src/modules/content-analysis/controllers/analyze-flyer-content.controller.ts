
import type { Request, Response, NextFunction } from "express";
import { z } from "zod";

import { getProjectFlyerDraft } from "../../ai-content/services/generated-flyer-draft.service";
import { analyzeFlyerContent } from "../services/content-analysis.service";

const analyzeFlyerParamsSchema = z.object({
  projectId: z.string().trim().min(1, "Project ID is required."),
  draftId: z.string().trim().min(1, "Draft ID is required."),
});

export async function analyzeFlyerContentController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    // 1. Validate request parameters
    const { projectId, draftId } =
      analyzeFlyerParamsSchema.parse(req.params);

    // 2. Retrieve the latest saved flyer draft
    const draft = await getProjectFlyerDraft(
      projectId,
      draftId,
    );

    // 3. Analyze the saved flyer content
    const report = analyzeFlyerContent({
      projectId,
      draftId,
      flyerContent: draft.flyerContent,
      documentAnalysis: draft.analysis,
    });

    // 4. Return the analysis report
    res.status(200).json({
      success: true,
      message: "Flyer content analysis completed successfully.",
      data: report,
    });
  } catch (error) {
    next(error);
  }
}
