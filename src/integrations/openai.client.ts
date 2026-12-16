import OpenAI from "openai";

import { env } from "../config";

import { AppError } from "../shared/errors";

// ======================================================
// 1. AI MODEL PURPOSE
// ======================================================

export type OpenAIModelPurpose =
  | "content"
  | "design"
  | "image";

// ======================================================
// 2. CENTRALIZED OPENAI CLIENT
// ======================================================

export const openaiClient: OpenAI | null =
  env.AI_ENABLED &&
  env.AI_PROVIDER === "openai" &&
  env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: env.OPENAI_API_KEY,

        timeout: env.AI_TIMEOUT_MS,

        maxRetries: env.AI_MAX_RETRIES,
      })
    : null;

// ======================================================
// 3. CHECK OPENAI AVAILABILITY
// ======================================================

export function isOpenAIEnabled(): boolean {
  return (
    env.AI_ENABLED &&
    env.AI_PROVIDER === "openai" &&
    openaiClient !== null
  );
}

// ======================================================
// 4. GET OPENAI CLIENT
// ======================================================

export function getOpenAIClient(): OpenAI {
  if (!env.AI_ENABLED) {
    throw new AppError(
      "External AI integration is disabled.",
      503,
    );
  }

  if (!openaiClient) {
    throw new AppError(
      "OpenAI client is not configured.",
      503,
    );
  }

  return openaiClient;
}

// ======================================================
// 5. RESOLVE MODEL BY PURPOSE
// ======================================================

export function getOpenAIModel(
  purpose: OpenAIModelPurpose,
): string {
  if (!isOpenAIEnabled()) {
    throw new AppError(
      "External AI integration is unavailable.",
      503,
    );
  }

  let model: string | undefined;

  switch (purpose) {
    case "content":
      model = env.OPENAI_MODEL;
      break;

    case "design":
      model = env.OPENAI_DESIGN_MODEL;
      break;

    case "image":
      if (!env.AI_IMAGE_GENERATION_ENABLED) {
        throw new AppError(
          "AI image generation is disabled.",
          503,
        );
      }

      model = env.OPENAI_IMAGE_MODEL;
      break;
  }

  if (!model) {
    throw new AppError(
      `OpenAI model is not configured for ${purpose}.`,
      503,
    );
  }

  return model;
}

// ======================================================
// 6. CHECK IMAGE GENERATION AVAILABILITY
// ======================================================

export function isOpenAIImageGenerationEnabled(): boolean {
  return (
    isOpenAIEnabled() &&
    env.AI_IMAGE_GENERATION_ENABLED &&
    Boolean(env.OPENAI_IMAGE_MODEL)
  );
}

// ======================================================
// 7. GET IMAGE GENERATION CLIENT
// ======================================================

export function getOpenAIImageClient(): OpenAI {
  if (!env.AI_IMAGE_GENERATION_ENABLED) {
    throw new AppError(
      "AI image generation is disabled.",
      503,
    );
  }

  const client = getOpenAIClient();

  getOpenAIModel("image");

  return client;
}

// ======================================================
// 8. SAFE CONFIGURATION STATUS
// ======================================================

export function getOpenAIConfigurationStatus() {
  return {
    provider: env.AI_PROVIDER,

    enabled: isOpenAIEnabled(),

    apiKeyConfigured: Boolean(
      env.OPENAI_API_KEY,
    ),

    contentModelConfigured: Boolean(
      env.OPENAI_MODEL,
    ),

    designModelConfigured: Boolean(
      env.OPENAI_DESIGN_MODEL,
    ),

    imageGenerationEnabled:
      isOpenAIImageGenerationEnabled(),

    imageModelConfigured: Boolean(
      env.OPENAI_IMAGE_MODEL,
    ),

    timeoutMs: env.AI_TIMEOUT_MS,

    maxRetries: env.AI_MAX_RETRIES,
  };
}