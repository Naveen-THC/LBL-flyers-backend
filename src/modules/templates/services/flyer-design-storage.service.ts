import { AppError } from "../../../shared/errors";

import {
  buildDesignContext,
} from "./design-context.service";

import {
  createVisualDesignFingerprint,
  compareFlyerDesigns,
} from "./design-variation.service";

import {
  validateGeneratedFlyerDesign,
} from "./design-validation.service";

import {
  validateSavedFlyerDesign,
} from "../schemas/saved-flyer-design.schema";

import {
  saveFlyerDesign,
  getFlyerDesign,
  listFlyerDesigns,
  getLatestFlyerDesign,
  getActiveFlyerDesign,
  setActiveFlyerDesign,
  clearActiveFlyerDesign,
  getFlyerDesignHistoryState,
} from "../repositories/flyer-design.repository";

import type {
  SaveFlyerDesignResult,
  ListFlyerDesignsOptions,
  FlyerDesignListResult,
} from "../repositories/flyer-design.repository";

import type {
  SavedFlyerDesign,
  FlyerDesignHistoryState,
} from "../schemas/saved-flyer-design.schema";

import type {
  DesignVariationSuccessResult,
} from "../types/design-variation.types";

import type {
  DesignContext,
} from "../types/design-context.types";

import type {
  FlyerDesignPlan,
} from "../schemas/flyer-design-plan.schema";

// ======================================================
// 1. SERVICE INPUT TYPES
// ======================================================

export interface StoreGeneratedFlyerDesignInput {
  projectId: string;

  draftId: string;

  result: DesignVariationSuccessResult;

  availableFonts: readonly string[];

  previousDesignId?: string;

  signal?: AbortSignal;
}

export interface SavedFlyerDesignDetails {
  design: SavedFlyerDesign;

  isCurrentSource: boolean;

  isStale: boolean;

  isActive: boolean;
}

// ======================================================
// 2. CANCELLATION CHECK
// ======================================================

function ensureNotCancelled(
  signal?: AbortSignal,
): void {
  if (signal?.aborted) {
    throw new AppError(
      "Design storage operation was cancelled.",
      409,
    );
  }
}

// ======================================================
// 3. SOURCE COMPATIBILITY CHECK
// ======================================================

export function isDesignSourceCurrent(
  designPlan: FlyerDesignPlan,
  context: DesignContext,
): boolean {
  return (
    designPlan.projectId ===
      context.projectId &&

    designPlan.draftId ===
      context.draftId &&

    designPlan.sourceDraftUpdatedAt ===
      context.sourceDraftUpdatedAt &&

    designPlan.sourceFingerprint ===
      context.sourceFingerprint &&

    designPlan.pageSettings.pageCount ===
      context.pageSettings.pageCount &&

    designPlan.pageSettings.pageFormat ===
      context.pageSettings.pageFormat &&

    designPlan.pageSettings.orientation ===
      context.pageSettings.orientation
  );
}

// ======================================================
// 4. VERIFY CURRENT SOURCE
// ======================================================

function ensureCurrentDesignSource(
  designPlan: FlyerDesignPlan,
  context: DesignContext,
): void {
  if (
    !isDesignSourceCurrent(
      designPlan,
      context,
    )
  ) {
    throw new AppError(
      "The flyer content, assets or page settings have changed. Generate a new design.",
      409,
    );
  }
}

// ======================================================
// 5. STORE GENERATED DESIGN
// ======================================================

export async function storeGeneratedFlyerDesign(
  input: StoreGeneratedFlyerDesignInput,
): Promise<SaveFlyerDesignResult> {
  const {
    projectId,
    draftId,
    result,
    availableFonts,
    signal,
  } = input;

  ensureNotCancelled(signal);

  // ----------------------------------------------------
  // A. Verify generation result
  // ----------------------------------------------------

  if (
    !result ||
    result.success !== true
  ) {
    throw new AppError(
      "Only successful design generation results can be saved.",
      400,
    );
  }

  if (
    !result.validation.schemaValid ||
    !result.validation.canProceedToRendering ||
    result.validation.status === "failed"
  ) {
    throw new AppError(
      "The generated design has not passed validation.",
      422,
    );
  }

  const designPlan = result.designPlan;

  if (
    designPlan.projectId !== projectId ||
    designPlan.draftId !== draftId
  ) {
    throw new AppError(
      "The generated design does not belong to this project and draft.",
      409,
    );
  }

  // ----------------------------------------------------
  // B. Rebuild latest design context
  // ----------------------------------------------------

  const context = await buildDesignContext(
    projectId,
    draftId,
  );

  ensureNotCancelled(signal);

  // ----------------------------------------------------
  // C. Check source content and assets
  // ----------------------------------------------------

  ensureCurrentDesignSource(
    designPlan,
    context,
  );

  // ----------------------------------------------------
  // D. Independently validate again before storage
  // ----------------------------------------------------

  const validation =
    validateGeneratedFlyerDesign({
      designPlan,

      context,

      availableFonts,
    });

  if (!validation.canProceedToRendering) {
    throw new AppError(
      "The generated design failed final storage validation.",
      422,
    );
  }

  // ----------------------------------------------------
  // E. Verify regeneration information
  // ----------------------------------------------------

  let previousDesignId: string | null = null;

  let similarity:
    DesignVariationSuccessResult["similarity"] =
      null;

  if (result.mode === "regenerate") {
    if (
      !input.previousDesignId ||
      !result.similarity
    ) {
      throw new AppError(
        "Regeneration requires a previous saved design.",
        400,
      );
    }

    const previousDesign =
      await getFlyerDesign(
        projectId,
        draftId,
        input.previousDesignId,
      );

    ensureCurrentDesignSource(
      previousDesign.designPlan,
      context,
    );

    if (
      previousDesign.generationId !==
      result.similarity.previousGenerationId
    ) {
      throw new AppError(
        "The regeneration result references a different previous design.",
        409,
      );
    }

    previousDesignId =
      previousDesign.designId;

    // Recalculate similarity using the stored design.

    similarity = compareFlyerDesigns(
      previousDesign.designPlan,
      designPlan,
    );
  } else if (
    input.previousDesignId !== undefined ||
    result.similarity !== null
  ) {
    throw new AppError(
      "New design generation cannot reference a previous design.",
      400,
    );
  }

  // ----------------------------------------------------
  // F. Create visual fingerprint
  // ----------------------------------------------------

  const visualFingerprint =
    createVisualDesignFingerprint(
      designPlan,
    );

  // ----------------------------------------------------
  // G. Prepare validated storage record
  // ----------------------------------------------------

  const preparedRecord =
    validateSavedFlyerDesign({
      schemaVersion: 1,

      designId: designPlan.generationId,

      projectId,

      draftId,

      generationId:
        designPlan.generationId,

      // Temporary value for schema validation.
      // Repository assigns the actual version.

      versionNumber: 1,

      mode: result.mode,

      previousDesignId,

      sourceDraftUpdatedAt:
        designPlan.sourceDraftUpdatedAt,

      sourceFingerprint:
        designPlan.sourceFingerprint,

      visualFingerprint,

      designPlan,

      metadata: result.metadata,

      validation,

      similarity,

      status: "draft",

      reviewRequired: true,

      createdAt: new Date().toISOString(),
    });

  ensureNotCancelled(signal);

  // ----------------------------------------------------
  // H. Save through repository
  // ----------------------------------------------------

  return saveFlyerDesign({
    projectId: preparedRecord.projectId,

    draftId: preparedRecord.draftId,

    generationId:
      preparedRecord.generationId,

    mode: preparedRecord.mode,

    previousDesignId:
      preparedRecord.previousDesignId,

    sourceDraftUpdatedAt:
      preparedRecord.sourceDraftUpdatedAt,

    sourceFingerprint:
      preparedRecord.sourceFingerprint,

    visualFingerprint:
      preparedRecord.visualFingerprint,

    designPlan: preparedRecord.designPlan,

    metadata: preparedRecord.metadata,

    validation: preparedRecord.validation,

    similarity: preparedRecord.similarity,

    status: "draft",

    reviewRequired: true,
  });
}

// ======================================================
// 6. GET DESIGN WITH CURRENT SOURCE STATUS
// ======================================================

export async function getSavedFlyerDesignDetails(
  projectId: string,
  draftId: string,
  designId: string,
): Promise<SavedFlyerDesignDetails> {
  const [
    design,
    context,
    history,
  ] = await Promise.all([
    getFlyerDesign(
      projectId,
      draftId,
      designId,
    ),

    buildDesignContext(
      projectId,
      draftId,
    ),

    getFlyerDesignHistoryState(
      projectId,
      draftId,
    ),
  ]);

  const isCurrentSource =
    isDesignSourceCurrent(
      design.designPlan,
      context,
    );

  return {
    design,

    isCurrentSource,

    isStale: !isCurrentSource,

    isActive:
      isCurrentSource &&
      history?.activeDesignId === designId,
  };
}

// ======================================================
// 7. LIST DESIGN HISTORY
// ======================================================

export async function listSavedFlyerDesigns(
  projectId: string,
  draftId: string,
  options: ListFlyerDesignsOptions = {},
): Promise<FlyerDesignListResult> {
  return listFlyerDesigns(
    projectId,
    draftId,
    options,
  );
}

// ======================================================
// 8. GET LATEST SAVED DESIGN
// ======================================================

export async function getLatestSavedFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<SavedFlyerDesign | null> {
  return getLatestFlyerDesign(
    projectId,
    draftId,
  );
}

// ======================================================
// 9. GET CURRENT ACTIVE DESIGN
// ======================================================

export async function getCurrentActiveFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<SavedFlyerDesign | null> {
  const design = await getActiveFlyerDesign(
    projectId,
    draftId,
  );

  if (!design) {
    return null;
  }

  const context = await buildDesignContext(
    projectId,
    draftId,
  );

  // Do not return stale designs for rendering.

  if (
    !isDesignSourceCurrent(
      design.designPlan,
      context,
    )
  ) {
    return null;
  }

  return design;
}

// ======================================================
// 10. SELECT A SAVED DESIGN
// ======================================================

export async function selectSavedFlyerDesign(
  projectId: string,
  draftId: string,
  designId: string,
): Promise<SavedFlyerDesign> {
  const design = await getFlyerDesign(
    projectId,
    draftId,
    designId,
  );

  const context = await buildDesignContext(
    projectId,
    draftId,
  );

  ensureCurrentDesignSource(
    design.designPlan,
    context,
  );

  return setActiveFlyerDesign(
    projectId,
    draftId,
    designId,
    {
      sourceDraftUpdatedAt:
        context.sourceDraftUpdatedAt,

      sourceFingerprint:
        context.sourceFingerprint,
    },
  );
}

// ======================================================
// 11. REMOVE ACTIVE DESIGN SELECTION
// ======================================================

export async function deselectSavedFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<void> {
  return clearActiveFlyerDesign(
    projectId,
    draftId,
  );
}

// ======================================================
// 12. GET HISTORY METADATA
// ======================================================

export async function getSavedFlyerDesignHistory(
  projectId: string,
  draftId: string,
): Promise<FlyerDesignHistoryState | null> {
  return getFlyerDesignHistoryState(
    projectId,
    draftId,
  );
}