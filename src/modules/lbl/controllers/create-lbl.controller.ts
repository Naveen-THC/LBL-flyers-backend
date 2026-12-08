
import type { Request, Response } from "express";
import { createLblProject } from "../services/create-lbl.service";

export const createLblController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const files = req.files as Express.Multer.File[] | undefined;

  const result = await createLblProject(
    req.body,
    files ?? []
  );

  res.status(201).json({
    success: true,
    message: "LBL project created successfully",
    data: {
      project: result.project,
      documents: result.documents,
    },
  });
};

