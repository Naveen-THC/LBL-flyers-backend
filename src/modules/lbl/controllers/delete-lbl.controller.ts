
import type { Request, Response } from "express";
import { AppError } from "../../../shared/errors";
import { deleteLblProject } from "../services/create-lbl.service";

export const deleteLblController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const projectId = req.params.projectId;

  const deleted = await deleteLblProject(
    Array.isArray(projectId) ? projectId[0] : projectId
  );

  if (!deleted) {
    throw new AppError("LBL project not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "LBL project deleted successfully",
  });
};
