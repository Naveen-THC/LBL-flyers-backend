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
// 2. CENTRALIZED TRACKED AI REQUEST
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
    const response =
      await client.chat.completions.create(
        {
          model: configuredModel,

          messages: input.messages,

          response_format: {
            type: "json_object",
          },

          ...(input.temperature !== undefined
            ? {
                temperature: input.temperature,
              }
            : {}),
        },

        {
          signal: input.signal,
        },
      );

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