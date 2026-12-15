import type {
  DesignContext,
} from "./design-context.types";

import type {
  CreativeDesignProvider,
  CreativeDesignGenerationMetadata,
  CreativeDesignError,
} from "./creative-design-provider.types";

import type {
  FlyerDesignPlan,
} from "../schemas/flyer-design-plan.schema";

import type {
  DesignValidationReport,
} from "../schemas/design-validation.schema";

// ======================================================
// 1. GENERATION MODE
// ======================================================

export type DesignGenerationMode =
  | "generate"
  | "regenerate";

// ======================================================
// 2. SIMILARITY CLASSIFICATION
// ======================================================

export type DesignSimilarityLevel =
  | "distinct"
  | "moderately_similar"
  | "highly_similar"
  | "identical";

// ======================================================
// 3. SIMILARITY COMPONENTS
// All scores range from 0 to 100.
// Higher scores indicate greater similarity.
// ======================================================

export interface DesignSimilarityComponents {
  layout: number;

  colorPalette: number;

  typography: number;

  background: number;

  imagePlacement: number;

  decoration: number;
}

// ======================================================
// 4. PAGE-WISE SIMILARITY
// ======================================================

export interface PageDesignSimilarity {
  pageNumber: number;

  layoutSimilarity: number;

  imagePlacementSimilarity: number | null;

  backgroundSimilarity: number;

  decorationSimilarity: number;
}

// ======================================================
// 5. COMPLETE SIMILARITY REPORT
// ======================================================

export interface DesignSimilarityReport {
  previousGenerationId: string;

  currentGenerationId: string;

  overallSimilarity: number;

  similarityLevel: DesignSimilarityLevel;

  components: DesignSimilarityComponents;

  pages: PageDesignSimilarity[];

  meaningfulVariation: boolean;

  recommendations: string[];

  comparedAt: string;
}

// ======================================================
// 6. GENERATION INPUT
// ======================================================

export interface GenerateDesignVariationInput {
  context: DesignContext;

  provider: CreativeDesignProvider;

  availableFonts: readonly string[];

  previousDesign?: FlyerDesignPlan;

  signal?: AbortSignal;
}

// ======================================================
// 7. VARIATION ERROR CODES
// ======================================================

export type DesignVariationErrorCode =
  | CreativeDesignError["code"]
  | "INVALID_PREVIOUS_DESIGN"
  | "SOURCE_CHANGED"
  | "DESIGN_VALIDATION_FAILED"
  | "INVALID_GENERATION_METADATA";

// ======================================================
// 8. VARIATION ERROR
// ======================================================

export interface DesignVariationError {
  code: DesignVariationErrorCode;

  message: string;

  retryable: boolean;
}

// ======================================================
// 9. SUCCESSFUL GENERATION
// ======================================================

export interface DesignVariationSuccessResult {
  success: true;

  mode: DesignGenerationMode;

  designPlan: FlyerDesignPlan;

  metadata: CreativeDesignGenerationMetadata;

  validation: DesignValidationReport;

  similarity: DesignSimilarityReport | null;

  reviewRequired: true;
}

// ======================================================
// 10. FAILED GENERATION
// ======================================================

export interface DesignVariationFailureResult {
  success: false;

  mode: DesignGenerationMode;

  generationId: string;

  error: DesignVariationError;

  metadata: CreativeDesignGenerationMetadata | null;

  validation: DesignValidationReport | null;
}

// ======================================================
// 11. COMPLETE RESULT
// ======================================================

export type DesignVariationResult =
  | DesignVariationSuccessResult
  | DesignVariationFailureResult;