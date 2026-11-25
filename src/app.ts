
import express from "express";
import cors from "cors";

const app = express();

// Global middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Basic health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "LBL Pharmacy API is running",
    timestamp: new Date().toISOString(),
  });
});

export default app;
