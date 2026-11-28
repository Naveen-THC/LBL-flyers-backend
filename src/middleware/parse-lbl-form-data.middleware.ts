
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../shared/errors";

export const parseLblFormData = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  try {
    const targetAudience = req.body.targetAudience;

    if (typeof targetAudience === "string") {
      const parsed = JSON.parse(targetAudience);

      if (!Array.isArray(parsed)) {
        throw new Error("Target audience must be an array.");
      }

      req.body.targetAudience = parsed;
    }

    next();
  } catch {
    next(
      new AppError(
        'Invalid targetAudience. Send it as ["Doctors","Patients"].',
        400
      )
    );
  }
};
