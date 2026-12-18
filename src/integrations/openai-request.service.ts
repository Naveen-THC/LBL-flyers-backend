import {
  getOpenAIClient,
  getOpenAIModel,
} from "./openai.client";

import {
  createAIUsageId,
  extractOpenAITokenUsage,
  trackAIUsageSafely,
  type AIUsageContext,
  type AITokenUsage,
} from "../modules/ai-usage";

// ======================================================
// 1. REQUEST TYPES
// ======================================================

export interface OpenAITextMessage {
  role: "system" | "user";
  content: string;
}

export interface OpenAITextRequestInput {
  messages: OpenAITextMessage[];

  context: AIUsageContext;

  purpose: "content" | "design";

  temperature?: number;

  signal?: AbortSignal;
}

// ======================================================
// 2. MODEL TEMPERATURE COMPATIBILITY
// ======================================================

function resolveTemperatureParameters(
  model: string,
  temperature?: number,
): { temperature?: number } {
  const normalizedModel = model.trim().toLowerCase();

  // GPT-6 Luna supports only the default temperature.
  // Omit the parameter completely.

  if (normalizedModel === "gpt-6-luna") {
    return {};
  }

  // No custom temperature was requested.

  if (temperature === undefined) {
    return {};
  }

  // Preserve existing behaviour for other models.

  return {
    temperature,
  };
}

// ======================================================
// 3. CENTRALIZED TRACKED AI REQUEST
// ======================================================

export async function requestTrackedOpenAIText(
  input: OpenAITextRequestInput,
) {
  // Configuration checks happen before usage tracking.
  // Disabled AI does not represent an external request.

  const client = getOpenAIClient();

  const configuredModel = getOpenAIModel(
    input.purpose,
  );

  const usageId = createAIUsageId();

  const startedAt = new Date();

  let model = configuredModel;

  let usage: AITokenUsage | null = null;

  let providerRequestId: string | null = null;

  let status: "success" | "failed" = "failed";

  let errorCode: string | null = null;

  try {
    // Resolve model-compatible request parameters.

    const temperatureParameters =
      resolveTemperatureParameters(
        configuredModel,
        input.temperature,
      );

    // Execute actual OpenAI request.

    const response =
      await client.chat.completions.create(
        {
          model: configuredModel,

          messages: input.messages,

          response_format: {
            type: "json_object",
          },

          ...temperatureParameters,
        },

        {
          signal: input.signal,
        },
      );

    // Collect provider response information.

    providerRequestId = response.id;

    model = response.model || configuredModel;

    usage = extractOpenAITokenUsage(
      response.usage,
    );

    status = "success";

    return response;

  } catch (error) {
    errorCode = input.signal?.aborted
      ? "CANCELLED"
      : "PROVIDER_REQUEST_FAILED";

    throw error;

  } finally {
    // Preserve centralized AI usage tracking.

    await trackAIUsageSafely({
      ...input.context,

      usageId,

      providerRequestId,

      provider: "openai",

      model,

      status,

      usage,

      errorCode,

      startedAt,

      completedAt: new Date(),
    });
  }
}