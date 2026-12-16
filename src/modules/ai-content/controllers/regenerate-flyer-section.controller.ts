
import type { Request, Response } from "express";

import {
  regenerateSavedFlyerSection,
} from "../services/ai-content-generation.service";

import type {
  RegenerateFlyerSectionBody,
} from "../schemas/regenerate-flyer-section.schema";

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

export const regenerateFlyerSectionController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);
  const sectionIndex = Number(req.params.sectionIndex);

  const result = await regenerateSavedFlyerSection(
    projectId,
    draftId,
    sectionIndex,
    req.body as RegenerateFlyerSectionBody,
  );

  res.status(200).json({
    success: true,
    message: "Flyer section regenerated successfully.",
    data: result,
  });
};
