
import type { Request, Response } from "express";

import {
  generateFlyerForProject,
} from "../services/ai-content-generation.service";

export const generateFlyerContentController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const result = await generateFlyerForProject(
    Array.isArray(req.params.projectId)
      ? req.params.projectId[0]
      : req.params.projectId,
  );

  res.status(201).json({
    success: true,
    message: "Flyer content generated successfully.",
    data: result,
  });
};
