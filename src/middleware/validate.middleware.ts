
import type { RequestHandler } from "express";
import { z } from "zod";

export const validateBody = <T extends z.ZodType>(
  schema: T,
): RequestHandler => {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      return next(result.error);
    }

    req.body = result.data;
    next();
  };
};

export const validateParams = <T extends z.ZodType>(
  schema: T,
): RequestHandler => {
  return (req, _res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      return next(result.error);
    }

    Object.assign(req.params, result.data);
    next();
  };
};
