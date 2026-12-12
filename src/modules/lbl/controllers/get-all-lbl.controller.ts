
import type { Request, Response } from "express";
import { getAllLblProjects } from "../services/create-lbl.service";

export const getAllLblController = async (
  _req: Request,
  res: Response
): Promise<void> => {
  const projects = await getAllLblProjects();

  res.status(200).json({
    success: true,
    count: projects.length,
    data: projects,
  });
};
