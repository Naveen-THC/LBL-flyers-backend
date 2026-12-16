import OpenAI from "openai";

import { env } from "../../../config";

import {
  getOpenAIImageClient,
  getOpenAIModel,
  isOpenAIImageGenerationEnabled,
} from "../../../integrations";

import type {
  ImageGenerationProvider,
  ImageGenerationProviderInfo,
  ImageGenerationRequest,
  ImageGenerationResult,
  ImageGenerationErrorCode,
  ImageGenerationMetadata,
  ImageGenerationTokenUsage,
} from "../types/image-generation.types";

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// ======================================================
// 1. OPENAI IMAGE GENERATION PROVIDER
// ======================================================

export class OpenAIImageGenerationProvider
  implements ImageGenerationProvider
{
  public readonly info: ImageGenerationProviderInfo = {
    id: "openai-image-generation",

    name: "OpenAI Image Generation Provider",

    version: "1.0.0",

    model: env.OPENAI_IMAGE_MODEL ?? null,

    requiresExternalApi: true,
  };

  // ====================================================
  // 2. GENERATION METADATA
  // ====================================================

  private createMetadata(
    request: ImageGenerationRequest,
    startedAt: Date,
    usage: ImageGenerationTokenUsage | null,
    model: string | null,
  ): ImageGenerationMetadata {
    const completedAt = new Date();

    return {
      generationId: request.generationId,

      providerId: this.info.id,

      providerVersion: this.info.version,

      model,

      startedAt: startedAt.toISOString(),

      completedAt: completedAt.toISOString(),

      durationMs: Math.max(
        0,
        completedAt.getTime() -
          startedAt.getTime(),
      ),

      usage,
    };
  }

  // ====================================================
  // 3. EXTRACT TOKEN USAGE
  // ====================================================

  private extractUsage(
    usage:
      | {
          input_tokens?: number;

          output_tokens?: number;

          total_tokens?: number;

          input_tokens_details?: {
            text_tokens?: number;

            image_tokens?: number;
          } | null;
        }
      | null
      | undefined,
  ): ImageGenerationTokenUsage | null {
    if (!usage) {
      return null;
    }

    return {
      inputTokens:
        usage.input_tokens ?? null,

      outputTokens:
        usage.output_tokens ?? null,

      totalTokens:
        usage.total_tokens ?? null,

      inputTextTokens:
        usage.input_tokens_details
          ?.text_tokens ?? null,

      inputImageTokens:
        usage.input_tokens_details
          ?.image_tokens ?? null,
    };
  }

  // ====================================================
  // 4. GENERATE IMAGE
  // ====================================================

  public async generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult> {
    const startedAt = new Date();

    let model: string | null =
      this.info.model;

    let usage: ImageGenerationTokenUsage | null =
      null;

    const failure = (
      code: ImageGenerationErrorCode,
      message: string,
      retryable = false,
    ): ImageGenerationResult => ({
      success: false,

      error: {
        code,
        message,
        retryable,
      },

      metadata: this.createMetadata(
        request,
        startedAt,
        usage,
        model,
      ),
    });

    try {
      // Check cancellation.

      if (request.signal?.aborted) {
        return failure(
          "CANCELLED",
          "Image generation was cancelled.",
        );
      }

      // Check external AI authorization.

      if (!env.AI_ENABLED) {
        return failure(
          "EXTERNAL_PROVIDER_DISABLED",
          "External AI integration is disabled.",
        );
      }

      // Check image generation authorization.

      if (!env.AI_IMAGE_GENERATION_ENABLED) {
        return failure(
          "IMAGE_GENERATION_DISABLED",
          "AI image generation is disabled.",
        );
      }

      // Check provider configuration.

      if (!isOpenAIImageGenerationEnabled()) {
        return failure(
          "PROVIDER_NOT_CONFIGURED",
          "The image generation provider is not configured.",
        );
      }

      // Validate required generation information.

      if (
        !request.generationId.trim() ||
        !request.prompt.trim() ||
        request.prompt.length > 12000
      ) {
        return failure(
          "INVALID_REQUEST",
          "The image generation request is invalid.",
        );
      }

      // Get centralized client and model.

      const client = getOpenAIImageClient();

      model = getOpenAIModel("image");

      // Execute actual AI image generation.

      const response =
        await client.images.generate(
          {
            model,

            prompt: request.prompt,

            n: 1,

            size: request.size,

            quality: request.quality,

            background: request.background,

            output_format: "png",
          },

          {
            signal: request.signal,

            // Avoid automatically repeating an expensive
            // generation request after an ambiguous failure.
            maxRetries: 0,
          },
        );

      // Collect provider usage.

      usage = this.extractUsage(
        response.usage,
      );

      if (request.signal?.aborted) {
        return failure(
          "CANCELLED",
          "Image generation was cancelled.",
        );
      }

      // Extract generated image.

      const base64Image =
        response.data?.[0]?.b64_json;

      if (!base64Image) {
        return failure(
          "INVALID_PROVIDER_RESPONSE",
          "The AI provider returned no image data.",
        );
      }

      // Validate encoded response size before decoding.

      const maxBase64Length =
        Math.ceil(MAX_IMAGE_BYTES / 3) * 4;

      if (
        base64Image.length >
        maxBase64Length
      ) {
        return failure(
          "INVALID_PROVIDER_RESPONSE",
          "The generated image exceeds the allowed size.",
        );
      }

      // Validate base64 structure.

      if (
        base64Image.length % 4 !== 0 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(
          base64Image,
        )
      ) {
        return failure(
          "INVALID_PROVIDER_RESPONSE",
          "The provider returned invalid image encoding.",
        );
      }

      const buffer = Buffer.from(
        base64Image,
        "base64",
      );

      if (
        !buffer.length ||
        buffer.length > MAX_IMAGE_BYTES
      ) {
        return failure(
          "INVALID_PROVIDER_RESPONSE",
          "The generated image is empty or exceeds the allowed size.",
        );
      }

      // Return generated image.

      return {
        success: true,

        image: {
          buffer,

          mimeType: "image/png",

          fileSize: buffer.length,
        },

        metadata: this.createMetadata(
          request,
          startedAt,
          usage,
          model,
        ),
      };

    } catch (error) {
      // Handle cancellation.

      if (
        request.signal?.aborted ||
        error instanceof OpenAI.APIUserAbortError
      ) {
        return failure(
          "CANCELLED",
          "Image generation was cancelled.",
        );
      }

      // Handle timeout.

      if (
        error instanceof
        OpenAI.APIConnectionTimeoutError
      ) {
        return failure(
          "TIMEOUT",
          "The image generation request timed out.",
          true,
        );
      }

      // Handle connection failure.

      if (
        error instanceof
        OpenAI.APIConnectionError
      ) {
        return failure(
          "PROVIDER_UNAVAILABLE",
          "Unable to connect to the image generation provider.",
          true,
        );
      }

      // Handle provider API errors.

      if (error instanceof OpenAI.APIError) {
        const status = error.status;

        if (status === 429) {
          const quotaExceeded =
            error.code === "insufficient_quota";

          return failure(
            "RATE_LIMITED",
            quotaExceeded
              ? "Image generation quota is unavailable."
              : "Image generation request limit reached.",
            !quotaExceeded,
          );
        }

        if (
          status === 401 ||
          status === 403 ||
          status === 404
        ) {
          return failure(
            "PROVIDER_NOT_CONFIGURED",
            "Image provider credentials, permissions or model configuration are invalid.",
          );
        }

        if (status === 408) {
          return failure(
            "TIMEOUT",
            "The image generation request timed out.",
            true,
          );
        }

        if (
          typeof status === "number" &&
          status >= 500
        ) {
          return failure(
            "PROVIDER_UNAVAILABLE",
            "The image generation provider is temporarily unavailable.",
            true,
          );
        }

        return failure(
          "GENERATION_FAILED",
          "The provider could not generate the requested image.",
        );
      }

      return failure(
        "UNKNOWN_ERROR",
        "An unexpected image generation error occurred.",
      );
    }
  }
}

// ======================================================
// 5. DEFAULT PROVIDER INSTANCE
// ======================================================

export const openaiImageGenerationProvider =
  new OpenAIImageGenerationProvider();