import OpenAI from "openai";

import { env } from "../../../config";

import {
  getOpenAIModel,
  isOpenAIEnabled,
  requestTrackedOpenAIText,
} from "../../../integrations";

import { flyerDesignPlanSchema } from "../schemas/flyer-design-plan.schema";

import type {
  CreativeDesignProvider,
  CreativeDesignProviderInfo,
  CreativeDesignRequest,
  CreativeDesignResult,
  CreativeDesignErrorCode,
  CreativeDesignGenerationMetadata,
  CreativeDesignTokenUsage,
} from "../types/creative-design-provider.types";

// ======================================================
// 1. ACTUAL OPENAI CREATIVE DESIGN PROVIDER
// ======================================================

export class OpenAICreativeDesignProvider implements CreativeDesignProvider {
  public readonly info: CreativeDesignProviderInfo = {
    id: "openai-creative-design",

    name: "OpenAI Creative Design Provider",

    version: "1.0.0",

    planningMethod: "ai_assisted",

    requiresExternalApi: true,

    model: env.OPENAI_DESIGN_MODEL ?? null,
  };

  // ====================================================
  // 2. GENERATION METADATA
  // ====================================================

  private createMetadata(
    request: CreativeDesignRequest,
    startedAt: Date,
    usage: CreativeDesignTokenUsage | null = null,
    model: string | null = this.info.model,
  ): CreativeDesignGenerationMetadata {
    const completedAt = new Date();

    return {
      providerId: this.info.id,

      providerVersion: this.info.version,

      model,

      promptVersion: request.prompt.version,

      generationId: request.generationId,

      variationSeed: request.variationSeed,

      planningMethod: this.info.planningMethod,

      startedAt: startedAt.toISOString(),

      completedAt: completedAt.toISOString(),

      durationMs: Math.max(0, completedAt.getTime() - startedAt.getTime()),

      usage,
    };
  }

  // ====================================================
  // 3. STRUCTURED FAILURE RESPONSE
  // ====================================================

  private createFailure(
    request: CreativeDesignRequest,
    startedAt: Date,
    code: CreativeDesignErrorCode,
    message: string,
    retryable = false,
    usage: CreativeDesignTokenUsage | null = null,
    model: string | null = this.info.model,
  ): CreativeDesignResult {
    return {
      success: false,

      error: {
        code,

        message,

        retryable,
      },

      metadata: this.createMetadata(request, startedAt, usage, model),
    };
  }

  // ====================================================
  // 4. VALIDATE GENERATION CONTEXT
  // ====================================================

  private hasValidContext(request: CreativeDesignRequest): boolean {
    const context = request.context;

    if (
      !context.projectId?.trim() ||
      !context.draftId?.trim() ||
      !context.sourceDraftUpdatedAt ||
      !/^[a-f0-9]{64}$/.test(context.sourceFingerprint)
    ) {
      return false;
    }

    const pageCount = context.pageSettings.pageCount;

    if (
      !Number.isInteger(pageCount) ||
      pageCount < 2 ||
      pageCount > 20 ||
      pageCount % 2 !== 0
    ) {
      return false;
    }

    if (context.pages.length !== pageCount) {
      return false;
    }

    if (
      !request.generationId.trim() ||
      request.generationId.length > 200 ||
      !request.variationSeed.trim() ||
      request.variationSeed.length > 200 ||
      request.availableFonts.length === 0
    ) {
      return false;
    }

    return true;
  }

  // ====================================================
  // 5. VALIDATE DESIGN PROMPT
  // ====================================================

  private hasValidPrompt(request: CreativeDesignRequest): boolean {
    return Boolean(
      request.prompt.version?.trim() &&
      request.prompt.systemPrompt?.trim() &&
      request.prompt.userPrompt?.trim() &&
      request.prompt.outputSchema &&
      typeof request.prompt.outputSchema === "object",
    );
  }

  // ====================================================
  // 6. BUILD SYSTEM MESSAGE
  // ====================================================

  private buildSystemMessage(request: CreativeDesignRequest): string {
    return [
      request.prompt.systemPrompt,

      "The response must be a valid JSON object.",

      "Use the following JSON Schema as the required output contract.",

      JSON.stringify(request.prompt.outputSchema),

      "Do not include Markdown, code fences or explanations outside the JSON object.",
    ].join("\n\n");
  }

  // ====================================================
  // 7. EXTRACT TOKEN USAGE
  // ====================================================

  private extractTokenUsage(
    usage:
      | {
          prompt_tokens?: number;

          completion_tokens?: number;

          total_tokens?: number;

          prompt_tokens_details?: {
            cached_tokens?: number | null;
          } | null;
        }
      | null
      | undefined,
  ): CreativeDesignTokenUsage | null {
    if (!usage) {
      return null;
    }

    return {
      inputTokens: usage.prompt_tokens ?? null,

      outputTokens: usage.completion_tokens ?? null,

      cachedInputTokens: usage.prompt_tokens_details?.cached_tokens ?? null,

      totalTokens: usage.total_tokens ?? null,
    };
  }

  // ====================================================
  // 8. VERIFY RESPONSE SOURCE IDENTITY
  // ====================================================

  private matchesRequest(
    designPlan: {
      projectId: string;

      draftId: string;

      sourceDraftUpdatedAt: string;

      sourceFingerprint: string;

      generationId: string;

      variationSeed: string;

      planningMethod: string;

      pageSettings: {
        pageCount: number;

        pageFormat: string;

        orientation: string;
      };
    },
    request: CreativeDesignRequest,
  ): boolean {
    const context = request.context;

    return (
      designPlan.projectId === context.projectId &&
      designPlan.draftId === context.draftId &&
      designPlan.sourceDraftUpdatedAt === context.sourceDraftUpdatedAt &&
      designPlan.sourceFingerprint === context.sourceFingerprint &&
      designPlan.generationId === request.generationId &&
      designPlan.variationSeed === request.variationSeed &&
      designPlan.planningMethod === "ai_assisted" &&
      designPlan.pageSettings.pageCount === context.pageSettings.pageCount &&
      designPlan.pageSettings.pageFormat === context.pageSettings.pageFormat &&
      designPlan.pageSettings.orientation === context.pageSettings.orientation
    );
  }

  // ====================================================
  // 9. GENERATE ACTUAL AI DESIGN
  // ====================================================

  public async generate(
    request: CreativeDesignRequest,
  ): Promise<CreativeDesignResult> {
    const startedAt = new Date();

    let usage: CreativeDesignTokenUsage | null = null;

    let model: string | null = this.info.model;

    try {
      // ------------------------------------------------
      // STEP 1: CHECK CANCELLATION
      // ------------------------------------------------

      if (request.signal?.aborted) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "AI design generation was cancelled.",
        );
      }

      // ------------------------------------------------
      // STEP 2: CHECK EXTERNAL AI AUTHORIZATION
      // ------------------------------------------------

      if (!env.AI_ENABLED) {
        return this.createFailure(
          request,
          startedAt,
          "EXTERNAL_PROVIDER_DISABLED",
          "External AI integration is disabled.",
        );
      }

      // ------------------------------------------------
      // STEP 3: CHECK PROVIDER CONFIGURATION
      // ------------------------------------------------

      if (!isOpenAIEnabled() || !env.OPENAI_DESIGN_MODEL) {
        return this.createFailure(
          request,
          startedAt,
          "PROVIDER_NOT_CONFIGURED",
          "The OpenAI creative design provider is not configured.",
        );
      }

      // ------------------------------------------------
      // STEP 4: VALIDATE SOURCE CONTEXT
      // ------------------------------------------------

      if (!this.hasValidContext(request)) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_CONTEXT",
          "The flyer design context is invalid or incomplete.",
        );
      }

      // ------------------------------------------------
      // STEP 5: VALIDATE PROMPT
      // ------------------------------------------------

      if (!this.hasValidPrompt(request)) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROMPT",
          "The flyer design prompt is invalid or incomplete.",
        );
      }

      // ------------------------------------------------
      // STEP 6: GET CENTRALIZED AI CLIENT
      // ------------------------------------------------

      model = getOpenAIModel("design");

      // ------------------------------------------------
      // STEP 7: EXECUTE ACTUAL AI REQUEST
      // ------------------------------------------------

      const response = await requestTrackedOpenAIText({
        purpose: "design",

        messages: [
          {
            role: "system",

            content: this.buildSystemMessage(request),
          },

          {
            role: "user",

            content: request.prompt.userPrompt,
          },
        ],

        context: {
          projectId: request.context.projectId,

          draftId: request.context.draftId,

          generationId: request.generationId,

          operation:
            request.mode === "regenerate"
              ? "flyer_design_regeneration"
              : "flyer_design_generation",
        },

        signal: request.signal,
      });

      // ------------------------------------------------
      // STEP 8: COLLECT RESPONSE METADATA
      // ------------------------------------------------

      usage = this.extractTokenUsage(response.usage);

      model = response.model || model;

      // ------------------------------------------------
      // STEP 9: CHECK CANCELLATION
      // ------------------------------------------------

      if (request.signal?.aborted) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "AI design generation was cancelled.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 10: EXTRACT AI RESPONSE
      // ------------------------------------------------

      const choice = response.choices[0];

      if (!choice) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI provider returned no design response.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 11: CHECK RESPONSE COMPLETION
      // ------------------------------------------------

      if (choice.finish_reason === "length") {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI design response exceeded the model output limit.",
          false,
          usage,
          model,
        );
      }

      if (choice.finish_reason !== "stop" || choice.message.refusal) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI provider did not return a completed design.",
          false,
          usage,
          model,
        );
      }

      const rawContent = choice.message.content;

      if (!rawContent?.trim()) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI provider returned an empty design response.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 12: PARSE STRUCTURED JSON
      // ------------------------------------------------

      let parsedResponse: unknown;

      try {
        parsedResponse = JSON.parse(rawContent);
      } catch {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI provider returned invalid JSON.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 13: VALIDATE DESIGN PLAN SCHEMA
      // ------------------------------------------------

      const validatedDesign = flyerDesignPlanSchema.safeParse(parsedResponse);

      if (!validatedDesign.success) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI-generated design does not satisfy the required design plan schema.",
          false,
          usage,
          model,
        );
      }

      const designPlan = validatedDesign.data;

      // ------------------------------------------------
      // STEP 14: VERIFY SOURCE IDENTITY
      // ------------------------------------------------

      if (!this.matchesRequest(designPlan, request)) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The AI-generated design changed protected source information or page settings.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 15: RETURN STRUCTURED DESIGN
      // ------------------------------------------------

      return {
        success: true,

        designPlan,

        metadata: this.createMetadata(request, startedAt, usage, model),
      };
    } catch (error) {
      // ------------------------------------------------
      // STEP 16: HANDLE CANCELLATION
      // ------------------------------------------------

      if (
        request.signal?.aborted ||
        error instanceof OpenAI.APIUserAbortError
      ) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "AI design generation was cancelled.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 17: HANDLE REQUEST TIMEOUT
      // ------------------------------------------------

      if (error instanceof OpenAI.APIConnectionTimeoutError) {
        return this.createFailure(
          request,
          startedAt,
          "TIMEOUT",
          "The AI design generation request timed out.",
          true,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 18: HANDLE CONNECTION ERRORS
      // ------------------------------------------------

      if (error instanceof OpenAI.APIConnectionError) {
        return this.createFailure(
          request,
          startedAt,
          "PROVIDER_UNAVAILABLE",
          "Unable to connect to the AI design provider.",
          true,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 19: HANDLE AI PROVIDER API ERRORS
      // ------------------------------------------------

      if (error instanceof OpenAI.APIError) {
        const status = error.status;

        if (status === 429) {
          const quotaExceeded = error.code === "insufficient_quota";

          return this.createFailure(
            request,
            startedAt,
            "RATE_LIMITED",
            quotaExceeded
              ? "The AI provider quota is unavailable."
              : "The AI provider request limit has been reached.",
            !quotaExceeded,
            usage,
            model,
          );
        }

        if (status === 401 || status === 403 || status === 404) {
          return this.createFailure(
            request,
            startedAt,
            "PROVIDER_NOT_CONFIGURED",
            "The AI provider credentials, permissions or model configuration are invalid.",
            false,
            usage,
            model,
          );
        }

        if (status === 408) {
          return this.createFailure(
            request,
            startedAt,
            "TIMEOUT",
            "The AI provider request timed out.",
            true,
            usage,
            model,
          );
        }

        if (typeof status === "number" && status >= 500) {
          return this.createFailure(
            request,
            startedAt,
            "PROVIDER_UNAVAILABLE",
            "The AI provider is temporarily unavailable.",
            true,
            usage,
            model,
          );
        }

        return this.createFailure(
          request,
          startedAt,
          "GENERATION_FAILED",
          "The AI provider could not process the design generation request.",
          false,
          usage,
          model,
        );
      }

      // ------------------------------------------------
      // STEP 20: HANDLE UNEXPECTED ERRORS
      // ------------------------------------------------

      return this.createFailure(
        request,
        startedAt,
        "UNKNOWN_ERROR",
        "An unexpected error occurred during AI design generation.",
        false,
        usage,
        model,
      );
    }
  }
}

// ======================================================
// 10. DEFAULT OPENAI PROVIDER INSTANCE
// ======================================================

export const openaiCreativeDesignProvider = new OpenAICreativeDesignProvider();
