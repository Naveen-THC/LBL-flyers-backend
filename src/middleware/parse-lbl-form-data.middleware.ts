
import type { Request, Response, NextFunction } from "express";
import { AppError } from "../shared/errors";

export const parseLblFormData = (
  req: Request,
  _res: Response,
  next: NextFunction
): void => {
  try {
    const { targetAudience, pageSettings } = req.body;

    if (typeof targetAudience === "string") {
      const parsedTargetAudience = JSON.parse(targetAudience);

      if (!Array.isArray(parsedTargetAudience)) {
        throw new Error("Target audience must be an array.");
      }

      req.body.targetAudience = parsedTargetAudience;
    }

    if (typeof pageSettings === "string") {
      const parsedPageSettings = JSON.parse(pageSettings);

      if (
        typeof parsedPageSettings !== "object" ||
        parsedPageSettings === null ||
        Array.isArray(parsedPageSettings)
      ) {
        throw new Error("Page settings must be an object.");
      }

      req.body.pageSettings = parsedPageSettings;
    }

    next();
  } catch {
    next(
      new AppError(
        "Invalid form data. Check targetAudience and pageSettings.",
        400
      )
    );
  }
};
