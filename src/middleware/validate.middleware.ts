import type { RequestHandler } from "express";
import { z } from "zod";

export const validateBody = <T extends z.ZodType>(
  schema: T
): RequestHandler => {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return next(result.error);
    }

    // Replace the original body with validated data
    req.body = result.data;

    next();
  };
};