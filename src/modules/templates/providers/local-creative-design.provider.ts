import { ZodError } from "zod";

import {
  generateDynamicDesignPlan,
} from "../services/dynamic-design-layout.service";

import type {
  CreativeDesignProvider,
  CreativeDesignProviderInfo,
  CreativeDesignRequest,
  CreativeDesignResult,
  CreativeDesignErrorCode,
  CreativeDesignGenerationMetadata,
} from "../types/creative-design-provider.types";


// ======================================================
// 1. PROVIDER IMPLEMENTATION
// ======================================================

export class LocalCreativeDesignProvider
  implements CreativeDesignProvider
{
  public readonly info:
    CreativeDesignProviderInfo = {
      id: "local-creative-design",

      name: "Local Creative Design Provider",

      version: "1.0.0",

      planningMethod: "rule_based",

      requiresExternalApi: false,

      model: null,
    };


  // ====================================================
  // 2. GENERATION METADATA
  // ====================================================

  private createMetadata(
    request: CreativeDesignRequest,
    startedAt: Date,
  ): CreativeDesignGenerationMetadata {
    const completedAt = new Date();

    return {
      providerId: this.info.id,

      providerVersion: this.info.version,

      model: this.info.model,

      promptVersion: request.prompt.version,

      generationId: request.generationId,

      variationSeed: request.variationSeed,

      planningMethod: this.info.planningMethod,

      startedAt: startedAt.toISOString(),

      completedAt: completedAt.toISOString(),

      durationMs: Math.max(
        0,
        completedAt.getTime() -
          startedAt.getTime(),
      ),

      usage: null,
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
  ): CreativeDesignResult {
    return {
      success: false,

      error: {
        code,
        message,
        retryable,
      },

      metadata: this.createMetadata(
        request,
        startedAt,
      ),
    };
  }


  // ====================================================
  // 4. GENERATE DESIGN
  // ====================================================

  public async generate(
    request: CreativeDesignRequest,
  ): Promise<CreativeDesignResult> {
    const startedAt = new Date();

    try {
      // Check cancellation before processing.
      if (request.signal?.aborted) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "Design generation was cancelled.",
        );
      }

      // Check required source information.
      if (
        !request.context.projectId ||
        !request.context.draftId ||
        !request.context.sourceFingerprint ||
        request.context.pages.length === 0
      ) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_CONTEXT",
          "Required design context is missing.",
        );
      }

      // Validate generation options.
      if (
        !request.generationId.trim() ||
        request.generationId.length > 200 ||
        !request.variationSeed.trim() ||
        request.variationSeed.length > 200 ||
        request.availableFonts.length === 0
      ) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_CONTEXT",
          "Invalid generation settings or missing available fonts.",
        );
      }

      // The prompt is retained for interface compatibility.
      // The local provider does not interpret natural language.
      if (
        !request.prompt.version ||
        !request.prompt.systemPrompt ||
        !request.prompt.userPrompt ||
        !request.prompt.outputSchema
      ) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROMPT",
          "The design prompt is incomplete.",
        );
      }

      const designPlan =
        generateDynamicDesignPlan(
          request,
        );

      if (request.signal?.aborted) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "Design generation was cancelled.",
        );
      }

      return {
        success: true,

        designPlan,

        metadata: this.createMetadata(
          request,
          startedAt,
        ),
      };

    } catch (error) {
      if (
        request.signal?.aborted ||
        (
          error instanceof Error &&
          error.message === "DESIGN_CANCELLED"
        )
      ) {
        return this.createFailure(
          request,
          startedAt,
          "CANCELLED",
          "Design generation was cancelled.",
        );
      }

      if (
        error instanceof Error &&
        error.message === "INVALID_CONTEXT"
      ) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_CONTEXT",
          "The design context is inconsistent with its source page settings or content assignments.",
        );
      }

      if (error instanceof ZodError) {
        return this.createFailure(
          request,
          startedAt,
          "INVALID_PROVIDER_RESPONSE",
          "The generated design does not satisfy the design plan schema.",
        );
      }

      return this.createFailure(
        request,
        startedAt,
        "GENERATION_FAILED",
        "Unable to generate the local flyer design.",
      );
    }
  }
}


// ======================================================
// 5. DEFAULT LOCAL PROVIDER INSTANCE
// ======================================================

export const localCreativeDesignProvider =
  new LocalCreativeDesignProvider();