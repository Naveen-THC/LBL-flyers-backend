
import type { Request, Response } from "express";
import { AppError } from "../../../shared/errors";
import { getLblProject } from "../services/create-lbl.service";

export const getLblController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const projectId = req.params.projectId;

  const project = await getLblProject(
    Array.isArray(projectId) ? projectId[0] : projectId
  );

  if (!project) {
    throw new AppError("LBL project not found", 404);
  }

  res.status(200).json({
    success: true,
    data: project,
  });
};
