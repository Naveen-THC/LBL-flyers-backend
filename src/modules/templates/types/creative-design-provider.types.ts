import type {
  DesignContext,
} from "./design-context.types";

import type {
  FlyerDesignPrompt,
} from "../prompts/flyer-design.prompt";

import type {
  FlyerDesignPlan,
} from "../schemas/flyer-design-plan.schema";


// ======================================================
// 1. DESIGN PLANNING METHOD
// ======================================================

export type CreativeDesignPlanningMethod =
  FlyerDesignPlan["planningMethod"];


// ======================================================
// 2. PROVIDER INFORMATION
// ======================================================

export interface CreativeDesignProviderInfo {
  id: string;

  name: string;

  version: string;

  planningMethod: CreativeDesignPlanningMethod;

  requiresExternalApi: boolean;

  model: string | null;
}


// ======================================================
// 3. DESIGN GENERATION REQUEST
// ======================================================

export interface CreativeDesignRequest {
  context: DesignContext;

  prompt: FlyerDesignPrompt;

  generationId: string;

  variationSeed: string;

  mode?: "generate" | "regenerate";

  availableFonts: readonly string[];

  previousDesignSummary?: string;

  signal?: AbortSignal;
}


// ======================================================
// 4. TOKEN USAGE INFORMATION
// ======================================================

export interface CreativeDesignTokenUsage {
  inputTokens: number | null;

  outputTokens: number | null;

  cachedInputTokens: number | null;

  totalTokens: number | null;
}


// ======================================================
// 5. GENERATION METADATA
// ======================================================

export interface CreativeDesignGenerationMetadata {
  providerId: string;

  providerVersion: string;

  model: string | null;

  promptVersion: string;

  generationId: string;

  variationSeed: string;

  planningMethod: CreativeDesignPlanningMethod;

  startedAt: string;

  completedAt: string;

  durationMs: number;

  usage: CreativeDesignTokenUsage | null;
}


// ======================================================
// 6. SUCCESSFUL GENERATION RESULT
// ======================================================

export interface CreativeDesignSuccessResult {
  success: true;

  // Provider output must be validated independently.
  designPlan: unknown;

  metadata: CreativeDesignGenerationMetadata;
}


// ======================================================
// 7. GENERATION ERROR CODES
// ======================================================

export type CreativeDesignErrorCode =
  | "INVALID_CONTEXT"
  | "INVALID_PROMPT"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_NOT_CONFIGURED"
  | "GENERATION_FAILED"
  | "INVALID_PROVIDER_RESPONSE"
  | "CONTENT_OVERFLOW"
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "CANCELLED"
  | "EXTERNAL_PROVIDER_DISABLED"
  | "UNKNOWN_ERROR";


// ======================================================
// 8. GENERATION ERROR INFORMATION
// ======================================================

export interface CreativeDesignError {
  code: CreativeDesignErrorCode;

  message: string;

  retryable: boolean;
}


// ======================================================
// 9. FAILED GENERATION RESULT
// ======================================================

export interface CreativeDesignFailureResult {
  success: false;

  error: CreativeDesignError;

  metadata: CreativeDesignGenerationMetadata;
}


// ======================================================
// 10. COMPLETE GENERATION RESULT
// ======================================================

export type CreativeDesignResult =
  | CreativeDesignSuccessResult
  | CreativeDesignFailureResult;


// ======================================================
// 11. PROVIDER INTERFACE
// ======================================================

export interface CreativeDesignProvider {
  readonly info: CreativeDesignProviderInfo;

  generate(
    request: CreativeDesignRequest,
  ): Promise<CreativeDesignResult>;
}


// ======================================================
// 12. VALIDATED GENERATION RESULT
// ======================================================

export interface ValidatedCreativeDesignResult {
  designPlan: FlyerDesignPlan;

  metadata: CreativeDesignGenerationMetadata;
}