import dotenv from "dotenv";
import { z } from "zod";

// Load environment variables
dotenv.config();

// Define environment variable rules
const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),

  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  FIREBASE_PROJECT_ID: z.string().optional(),

  CORS_ORIGINS: z.string().default("http://localhost:5173"),

  // AI Provider Configuration
  AI_PROVIDER: z.enum(["openai"]).default("openai"),

  OPENAI_API_KEY: z.string().optional(),

  OPENAI_MODEL: z.string().optional(),
});

// Validate environment variables
const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");
  console.error(parsedEnv.error.flatten().fieldErrors);
  process.exit(1);
}

// Export validated environment variables
export const env = parsedEnv.data;
