import { randomUUID } from "node:crypto";

import {
  type AIOperation,
  type AITokenUsage,
  type AIUsageStatus,
  type AIUsageRecord,
  validateAIUsageRecord,
} from "../schemas/ai-usage.schema";

import {
  saveAIUsageRecord,
} from "../repositories/ai-usage.repository";

// ======================================================
// 1. AI USAGE CONTEXT
// ======================================================

export interface AIUsageContext {
  projectId?: string | null;

  draftId?: string | null;

  generationId?: string | null;

  operation: AIOperation;
}

// ======================================================
// 2. AI USAGE TRACKING INPUT
// ======================================================

export interface TrackAIUsageInput
  extends AIUsageContext {
  usageId: string;

  providerRequestId?: string | null;

  provider: string;

  model?: string | null;

  status: AIUsageStatus;

  usage?: AITokenUsage | null;

  errorCode?: string | null;

  startedAt: Date;

  completedAt?: Date;
}

// ======================================================
// 3. OPENAI TOKEN USAGE INPUT
// ======================================================

export interface OpenAITokenUsageInput {
  prompt_tokens?: number | null;

  completion_tokens?: number | null;

  total_tokens?: number | null;

  prompt_tokens_details?: {
    cached_tokens?: number | null;
  } | null;
}

// ======================================================
// 4. GENERATE UNIQUE USAGE ID
// ======================================================

export function createAIUsageId(): string {
  return randomUUID();
}

// ======================================================
// 5. NORMALIZE TOKEN VALUES
// ======================================================

function normalizeTokenValue(
  value: unknown,
): number | null {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    return null;
  }

  return value;
}

// ======================================================
// 6. EXTRACT OPENAI TOKEN USAGE
// ======================================================

export function extractOpenAITokenUsage(
  usage?: OpenAITokenUsageInput | null,
): AITokenUsage | null {
  if (!usage) {
    return null;
  }

  return {
    inputTokens: normalizeTokenValue(
      usage.prompt_tokens,
    ),

    outputTokens: normalizeTokenValue(
      usage.completion_tokens,
    ),

    cachedInputTokens: normalizeTokenValue(
      usage.prompt_tokens_details?.cached_tokens,
    ),

    totalTokens: normalizeTokenValue(
      usage.total_tokens,
    ),
  };
}

// ======================================================
// 7. NORMALIZE OPTIONAL IDENTIFIERS
// ======================================================

function normalizeOptionalText(
  value?: string | null,
): string | null {
  return value?.trim() || null;
}

// ======================================================
// 8. TRACK AI USAGE
// ======================================================

export async function trackAIUsage(
  input: TrackAIUsageInput,
): Promise<{
  id: string;
  created: boolean;
}> {
  const completedAt =
    input.completedAt ?? new Date();

  const record: AIUsageRecord =
    validateAIUsageRecord({
      usageId: input.usageId,

      projectId: normalizeOptionalText(
        input.projectId,
      ),

      draftId: normalizeOptionalText(
        input.draftId,
      ),

      generationId: normalizeOptionalText(
        input.generationId,
      ),

      providerRequestId: normalizeOptionalText(
        input.providerRequestId,
      ),

      operation: input.operation,

      provider: input.provider,

      model: normalizeOptionalText(
        input.model,
      ),

      status: input.status,

      usage: input.usage ?? null,

      errorCode: normalizeOptionalText(
        input.errorCode,
      ),

      durationMs: Math.max(
        0,
        completedAt.getTime() -
          input.startedAt.getTime(),
      ),

      startedAt:
        input.startedAt.toISOString(),

      completedAt:
        completedAt.toISOString(),

      createdAt:
        new Date().toISOString(),
    });

  return saveAIUsageRecord(record);
}

// ======================================================
// 9. SAFE USAGE TRACKING
// ======================================================

export async function trackAIUsageSafely(
  input: TrackAIUsageInput,
): Promise<boolean> {
  try {
    await trackAIUsage(input);

    return true;
  } catch {
    // Never log confidential prompts,
    // medical content or API credentials.

    console.error(
      "AI usage tracking failed.",
      {
        usageId: input.usageId,
        operation: input.operation,
        provider: input.provider,
        status: input.status,
      },
    );

    return false;
  }
}