import type { RequestHandler } from "express";
import { AppError } from "../shared/errors";

export const notFoundHandler: RequestHandler = (
  _req,
  _res,
  next
) => {
  next(new AppError("API route not found", 404));
};