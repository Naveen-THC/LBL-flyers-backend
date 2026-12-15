import { AppError } from "../../../shared/errors";

import {
  buildDesignContext,
} from "./design-context.service";

import {
  generateDesignVariation,
} from "./design-variation.service";

import {
  storeGeneratedFlyerDesign,
  isDesignSourceCurrent,
} from "./flyer-design-storage.service";

import {
  getFlyerDesign,
} from "../repositories/flyer-design.repository";

import type {
  SaveFlyerDesignResult,
} from "../repositories/flyer-design.repository";

import type {
  CreativeDesignProvider,
} from "../types/creative-design-provider.types";

import type {
  DesignPreferences,
} from "../types/design-context.types";

import type {
  DesignVariationErrorCode,
} from "../types/design-variation.types";

// ======================================================
// 1. GENERATION INPUT
// ======================================================

export interface GenerateSavedFlyerDesignInput {
  projectId: string;

  draftId: string;

  preferences?: DesignPreferences;

  signal?: AbortSignal;
}

export interface RegenerateSavedFlyerDesignInput
  extends GenerateSavedFlyerDesignInput {
  designId: string;
}

// ======================================================
// 2. PROVIDER CONFIGURATION
// ======================================================

interface DesignGenerationConfiguration {
  provider: CreativeDesignProvider;

  availableFonts: readonly string[];
}

let activeConfiguration:
  | DesignGenerationConfiguration
  | null = null;

// ======================================================
// 3. CONFIGURE DESIGN GENERATION
// ======================================================

export function configureFlyerDesignGeneration(
  configuration: DesignGenerationConfiguration,
): void {
  if (
    !configuration.provider ||
    typeof configuration.provider.generate !==
      "function" ||
    !configuration.provider.info
  ) {
    throw new AppError(
      "Invalid creative design provider.",
      500,
    );
  }

  if (
    !Array.isArray(configuration.availableFonts) ||
    configuration.availableFonts.length === 0
  ) {
    throw new AppError(
      "A supported font registry is required.",
      500,
    );
  }

  activeConfiguration = {
    provider: configuration.provider,

    availableFonts: [
      ...configuration.availableFonts,
    ],
  };
}

// ======================================================
// 4. GET ACTIVE CONFIGURATION
// ======================================================

function getDesignGenerationConfiguration():
  DesignGenerationConfiguration {
  if (!activeConfiguration) {
    throw new AppError(
      "Flyer design generation is not configured.",
      503,
    );
  }

  return activeConfiguration;
}

// ======================================================
// 5. CANCELLATION
// ======================================================

function ensureNotCancelled(
  signal?: AbortSignal,
): void {
  if (signal?.aborted) {
    throw new AppError(
      "Design generation was cancelled.",
      409,
    );
  }
}

// ======================================================
// 6. MAP GENERATION ERRORS
// ======================================================

function getGenerationErrorStatus(
  code: DesignVariationErrorCode,
): number {
  switch (code) {
    case "INVALID_CONTEXT":
    case "INVALID_PROMPT":
    case "INVALID_PREVIOUS_DESIGN":
      return 400;

    case "SOURCE_CHANGED":
    case "CANCELLED":
      return 409;

    case "CONTENT_OVERFLOW":
    case "DESIGN_VALIDATION_FAILED":
      return 422;

    case "RATE_LIMITED":
      return 429;

    case "PROVIDER_UNAVAILABLE":
    case "PROVIDER_NOT_CONFIGURED":
    case "EXTERNAL_PROVIDER_DISABLED":
      return 503;

    case "TIMEOUT":
      return 504;

    default:
      return 502;
  }
}

// ======================================================
// 7. GENERATE AND SAVE NEW DESIGN
// ======================================================

export async function generateSavedFlyerDesign(
  input: GenerateSavedFlyerDesignInput,
): Promise<SaveFlyerDesignResult> {
  const {
    projectId,
    draftId,
    preferences,
    signal,
  } = input;

  ensureNotCancelled(signal);

  const configuration =
    getDesignGenerationConfiguration();

  // Build current source context.

  const context = await buildDesignContext(
    projectId,
    draftId,
    preferences,
  );

  ensureNotCancelled(signal);

  // Generate and independently validate design.

  const result = await generateDesignVariation({
    context,

    provider: configuration.provider,

    availableFonts:
      configuration.availableFonts,

    signal,
  });

  if (!result.success) {
    throw new AppError(
      result.error.message,

      getGenerationErrorStatus(
        result.error.code,
      ),
    );
  }

  ensureNotCancelled(signal);

  // Save validated design.

  return storeGeneratedFlyerDesign({
    projectId,

    draftId,

    result,

    availableFonts:
      configuration.availableFonts,

    signal,
  });
}

// ======================================================
// 8. REGENERATE AND SAVE DESIGN
// ======================================================

export async function regenerateSavedFlyerDesign(
  input: RegenerateSavedFlyerDesignInput,
): Promise<SaveFlyerDesignResult> {
  const {
    projectId,
    draftId,
    designId,
    preferences,
    signal,
  } = input;

  ensureNotCancelled(signal);

  const configuration =
    getDesignGenerationConfiguration();

  // Load previous saved design.

  const previousDesign = await getFlyerDesign(
    projectId,
    draftId,
    designId,
  );

  // Build current source context.

  const context = await buildDesignContext(
    projectId,
    draftId,
    preferences,
  );

  ensureNotCancelled(signal);

  // Reject outdated source designs.

  if (
    !isDesignSourceCurrent(
      previousDesign.designPlan,
      context,
    )
  ) {
    throw new AppError(
      "The previous design belongs to outdated content or assets. Generate a new design.",
      409,
    );
  }

  // Generate a new creative variation.

  const result = await generateDesignVariation({
    context,

    provider: configuration.provider,

    availableFonts:
      configuration.availableFonts,

    previousDesign:
      previousDesign.designPlan,

    signal,
  });

  if (!result.success) {
    throw new AppError(
      result.error.message,

      getGenerationErrorStatus(
        result.error.code,
      ),
    );
  }

  ensureNotCancelled(signal);

  // Preserve previous design and save new version.

  return storeGeneratedFlyerDesign({
    projectId,

    draftId,

    result,

    previousDesignId: designId,

    availableFonts:
      configuration.availableFonts,

    signal,
  });
}