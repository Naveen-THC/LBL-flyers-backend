import dotenv from "dotenv";
import { z } from "zod";

// ======================================================
// 1. LOAD ENVIRONMENT VARIABLES
// ======================================================

dotenv.config();

// ======================================================
// 2. REUSABLE CONFIGURATION SCHEMAS
// ======================================================

const optionalTextSchema = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || undefined);

const booleanEnvSchema = z
  .enum(["true", "false"])
  .default("false")
  .transform((value) => value === "true");

// ======================================================
// 3. ENVIRONMENT CONFIGURATION
// ======================================================

const envSchema = z
  .object({
    // Application configuration

    PORT: z.coerce
      .number()
      .int()
      .min(1)
      .max(65535)
      .default(5000),

    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    // Firebase configuration

    FIREBASE_PROJECT_ID: z.string().optional(),

    // CORS configuration

    CORS_ORIGINS: z
      .string()
      .default("http://localhost:5173"),

    // AI master switch

    AI_ENABLED: booleanEnvSchema,

    // AI provider configuration

    AI_PROVIDER: z
      .enum(["openai"])
      .default("openai"),

    OPENAI_API_KEY: optionalTextSchema,

    // AI content generation model

    OPENAI_MODEL: optionalTextSchema,

    // AI creative design model

    OPENAI_DESIGN_MODEL: optionalTextSchema,

    // AI image generation configuration

    AI_IMAGE_GENERATION_ENABLED: booleanEnvSchema,

    OPENAI_IMAGE_MODEL: optionalTextSchema,

    // AI request configuration

    AI_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .min(1000)
      .max(600000)
      .default(120000),

    AI_MAX_RETRIES: z.coerce
      .number()
      .int()
      .min(0)
      .max(5)
      .default(2),
  })

  // ====================================================
  // 4. CONDITIONAL CONFIGURATION VALIDATION
  // ====================================================

  .superRefine((config, ctx) => {
    if (
      config.AI_ENABLED &&
      !config.OPENAI_API_KEY
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["OPENAI_API_KEY"],

        message:
          "OpenAI API key is required when AI is enabled.",
      });
    }

    if (
      config.AI_IMAGE_GENERATION_ENABLED &&
      !config.AI_ENABLED
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["AI_IMAGE_GENERATION_ENABLED"],

        message:
          "AI must be enabled before enabling image generation.",
      });
    }

    if (
      config.AI_IMAGE_GENERATION_ENABLED &&
      !config.OPENAI_IMAGE_MODEL
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["OPENAI_IMAGE_MODEL"],

        message:
          "An image model is required when image generation is enabled.",
      });
    }
  });

// ======================================================
// 5. VALIDATE ENVIRONMENT VARIABLES
// ======================================================

const parsedEnv = envSchema.safeParse(process.env);

if (!parsedEnv.success) {
  console.error("Invalid environment configuration:");

  console.error(
    parsedEnv.error.flatten().fieldErrors,
  );

  process.exit(1);
}

// ======================================================
// 6. EXPORT VALIDATED CONFIGURATION
// ======================================================

export const env = parsedEnv.data;