
import type { Request, Response } from "express";
import { AppError } from "../../../shared/errors";
import { updateLblProject } from "../services/create-lbl.service";

export const updateLblController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const projectId = req.params.projectId;

  const project = await updateLblProject(
    Array.isArray(projectId) ? projectId[0] : projectId,
    req.body
  );

  if (!project) {
    throw new AppError("LBL project not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "LBL project updated successfully",
    data: project,
  });
};
