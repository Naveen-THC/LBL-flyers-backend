import type {
  ImageGenerationPurpose,
  ImageGenerationSize,
  ImageGenerationQuality,
  ImageGenerationBackground,
} from "../schemas/image-generation.schema";

// ======================================================
// 1. ASSET SOURCE
// ======================================================

export type FlyerAssetSource =
  | "user_uploaded"
  | "ai_generated";

// ======================================================
// 2. ASSET GENERATION METADATA
// ======================================================

export interface FlyerAssetGenerationMetadata {
  generationId: string;

  purpose: ImageGenerationPurpose;

  provider: string;

  model: string;

  generatedAt: string;

  reviewRequired: true;
}

// ======================================================
// 3. COMMON IMAGE FILE INPUT
// ======================================================

export interface FlyerAssetFileInput {
  originalname: string;

  mimetype: string;

  size: number;

  buffer: Buffer;
}

// ======================================================
// 4. ASSET STORAGE OPTIONS
// ======================================================

export interface SaveFlyerAssetOptions {
  pageNumber?: number | null;

  generation?: FlyerAssetGenerationMetadata;
}

// ======================================================
// 5. PROVIDER INFORMATION
// ======================================================

export interface ImageGenerationProviderInfo {
  id: string;

  name: string;

  version: string;

  model: string | null;

  requiresExternalApi: boolean;
}

// ======================================================
// 6. GENERATION REQUEST
// ======================================================

export interface ImageGenerationRequest {
  generationId: string;

  prompt: string;

  purpose: ImageGenerationPurpose;

  size: ImageGenerationSize;

  quality: ImageGenerationQuality;

  background: ImageGenerationBackground;

  signal?: AbortSignal;
}

// ======================================================
// 7. TOKEN USAGE
// ======================================================

export interface ImageGenerationTokenUsage {
  inputTokens: number | null;

  outputTokens: number | null;

  totalTokens: number | null;

  inputTextTokens: number | null;

  inputImageTokens: number | null;
}

// ======================================================
// 8. PROVIDER METADATA
// ======================================================

export interface ImageGenerationMetadata {
  generationId: string;

  providerId: string;

  providerVersion: string;

  model: string | null;

  startedAt: string;

  completedAt: string;

  durationMs: number;

  usage: ImageGenerationTokenUsage | null;
}

// ======================================================
// 9. GENERATED IMAGE
// ======================================================

export interface GeneratedFlyerImage {
  buffer: Buffer;

  mimeType: "image/png";

  fileSize: number;
}

// ======================================================
// 10. SUCCESSFUL RESULT
// ======================================================

export interface ImageGenerationSuccessResult {
  success: true;

  image: GeneratedFlyerImage;

  metadata: ImageGenerationMetadata;
}

// ======================================================
// 11. ERROR CODES
// ======================================================

export type ImageGenerationErrorCode =
  | "INVALID_REQUEST"
  | "EXTERNAL_PROVIDER_DISABLED"
  | "IMAGE_GENERATION_DISABLED"
  | "PROVIDER_NOT_CONFIGURED"
  | "PROVIDER_UNAVAILABLE"
  | "GENERATION_FAILED"
  | "INVALID_PROVIDER_RESPONSE"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "CANCELLED"
  | "UNKNOWN_ERROR";

// ======================================================
// 12. FAILED RESULT
// ======================================================

export interface ImageGenerationFailureResult {
  success: false;

  error: {
    code: ImageGenerationErrorCode;

    message: string;

    retryable: boolean;
  };

  metadata: ImageGenerationMetadata;
}

// ======================================================
// 13. COMPLETE PROVIDER RESULT
// ======================================================

export type ImageGenerationResult =
  | ImageGenerationSuccessResult
  | ImageGenerationFailureResult;

// ======================================================
// 14. PROVIDER INTERFACE
// ======================================================

export interface ImageGenerationProvider {
  readonly info: ImageGenerationProviderInfo;

  generate(
    request: ImageGenerationRequest,
  ): Promise<ImageGenerationResult>;
}