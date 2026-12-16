
import express from "express";
import cors from "cors";

import { env } from "./config";
import { errorHandler, notFoundHandler } from "./middleware";
import apiRoutes from "./routes";

const app = express();

const allowedOrigins = env.CORS_ORIGINS
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

// Global middleware
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "LBL Pharmacy API is running",
    timestamp: new Date().toISOString(),
  });
});

// Central API routes
app.use("/api", apiRoutes);

// Error handling (must remain at the bottom)
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
