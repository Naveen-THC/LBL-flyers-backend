import type { RequestHandler } from "express";
import { AppError } from "../shared/errors";

export const notFoundHandler: RequestHandler = (
  req,
  _res,
  next
) => {
  if (process.env.NODE_ENV !== "production") {
    console.log("========== API ROUTE NOT FOUND ==========");
    console.log("Method:", req.method);
    console.log("URL:", JSON.stringify(req.originalUrl.split("?")[0]));
    console.log("Path:", JSON.stringify(req.path));
    console.log("=========================================");
  }

  next(new AppError("API route not found", 404));
};