import { db } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";

import {
  validateSavedFlyerDesign,
  validateFlyerDesignHistoryState,
} from "../schemas/saved-flyer-design.schema";

import type {
  SavedFlyerDesign,
  FlyerDesignHistoryState,
} from "../schemas/saved-flyer-design.schema";

// ======================================================
// 1. COLLECTION CONFIGURATION
// ======================================================

const PROJECTS_COLLECTION = "lbl_projects";

const DRAFTS_COLLECTION = "generated_flyer_drafts";

const DESIGNS_COLLECTION = "designs";

const METADATA_COLLECTION = "design_metadata";

const HISTORY_DOCUMENT = "history";

const MAX_DOCUMENT_SIZE_BYTES = 900 * 1024;

const MAX_LIST_LIMIT = 50;

// ======================================================
// 2. REPOSITORY INPUT TYPES
// ======================================================

export type SaveFlyerDesignInput = Omit<
  SavedFlyerDesign,
  "schemaVersion" |
  "designId" |
  "versionNumber" |
  "createdAt"
>;

export interface SaveFlyerDesignResult {
  design: SavedFlyerDesign;

  created: boolean;
}

export interface ListFlyerDesignsOptions {
  limit?: number;

  beforeVersion?: number;
}

export interface FlyerDesignListResult {
  designs: SavedFlyerDesign[];

  hasMore: boolean;

  nextBeforeVersion: number | null;
}

export interface FlyerDesignSourceIdentity {
  sourceDraftUpdatedAt: string;

  sourceFingerprint: string;
}

// ======================================================
// 3. IDENTIFIER VALIDATION
// ======================================================

function validateIdentifier(
  value: string,
  fieldName: string,
): string {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > 200 ||
    value !== value.trim() ||
    value.includes("/") ||
    value === "." ||
    value === ".." ||
    /^__.*__$/.test(value)
  ) {
    throw new AppError(
      `Invalid ${fieldName}.`,
      400,
    );
  }

  return value;
}

// ======================================================
// 4. FIRESTORE REFERENCES
// ======================================================

function getProjectRef(projectId: string) {
  return db
    .collection(PROJECTS_COLLECTION)
    .doc(
      validateIdentifier(projectId, "project ID"),
    );
}

function getDraftRef(
  projectId: string,
  draftId: string,
) {
  return getProjectRef(projectId)
    .collection(DRAFTS_COLLECTION)
    .doc(
      validateIdentifier(draftId, "draft ID"),
    );
}

function getDesignsCollection(
  projectId: string,
  draftId: string,
) {
  return getDraftRef(projectId, draftId)
    .collection(DESIGNS_COLLECTION);
}

function getDesignRef(
  projectId: string,
  draftId: string,
  designId: string,
) {
  return getDesignsCollection(
    projectId,
    draftId,
  ).doc(
    validateIdentifier(designId, "design ID"),
  );
}

function getHistoryRef(
  projectId: string,
  draftId: string,
) {
  return getDraftRef(projectId, draftId)
    .collection(METADATA_COLLECTION)
    .doc(HISTORY_DOCUMENT);
}

// ======================================================
// 5. EMPTY HISTORY STATE
// ======================================================

function createEmptyHistoryState(
  projectId: string,
  draftId: string,
  now: string,
): FlyerDesignHistoryState {
  return {
    projectId,

    draftId,

    totalDesigns: 0,

    latestVersionNumber: 0,

    latestDesignId: null,

    activeDesignId: null,

    createdAt: now,

    updatedAt: now,
  };
}

// ======================================================
// 6. DOCUMENT SIZE PROTECTION
// ======================================================

function validateDocumentSize(
  data: unknown,
): void {
  const serialized = JSON.stringify(data);

  const size = Buffer.byteLength(
    serialized,
    "utf8",
  );

  if (size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new AppError(
      "Generated flyer design is too large to save.",
      413,
    );
  }
}

// ======================================================
// 7. PARSE SAVED DESIGN
// ======================================================

function parseStoredDesign(
  data: unknown,
  projectId: string,
  draftId: string,
  designId: string,
): SavedFlyerDesign {
  let design: SavedFlyerDesign;

  try {
    design = validateSavedFlyerDesign(data);
  } catch {
    throw new AppError(
      "Stored flyer design contains invalid data.",
      500,
    );
  }

  if (
    design.projectId !== projectId ||
    design.draftId !== draftId ||
    design.designId !== designId ||
    design.generationId !== designId
  ) {
    throw new AppError(
      "Stored flyer design identity is inconsistent.",
      500,
    );
  }

  return design;
}

// ======================================================
// 8. PARSE HISTORY STATE
// ======================================================

function parseStoredHistory(
  data: unknown,
  projectId: string,
  draftId: string,
): FlyerDesignHistoryState {
  let history: FlyerDesignHistoryState;

  try {
    history = validateFlyerDesignHistoryState(data);
  } catch {
    throw new AppError(
      "Stored design history contains invalid data.",
      500,
    );
  }

  if (
    history.projectId !== projectId ||
    history.draftId !== draftId
  ) {
    throw new AppError(
      "Design history identity is inconsistent.",
      500,
    );
  }

  if (
    history.totalDesigns !==
      history.latestVersionNumber ||
    (
      history.totalDesigns === 0 &&
      (
        history.latestDesignId !== null ||
        history.activeDesignId !== null
      )
    ) ||
    (
      history.totalDesigns > 0 &&
      history.latestDesignId === null
    )
  ) {
    throw new AppError(
      "Design history state is inconsistent.",
      500,
    );
  }

  return history;
}

// ======================================================
// 9. VERIFY PROJECT AND DRAFT
// ======================================================

async function ensureDraftExists(
  projectId: string,
  draftId: string,
): Promise<void> {
  const projectRef = getProjectRef(projectId);

  const draftRef = getDraftRef(
    projectId,
    draftId,
  );

  const [projectSnapshot, draftSnapshot] =
    await Promise.all([
      projectRef.get(),

      draftRef.get(),
    ]);

  if (!projectSnapshot.exists) {
    throw new AppError(
      "LBL project not found.",
      404,
    );
  }

  if (!draftSnapshot.exists) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }
}

// ======================================================
// 10. SAVE GENERATED DESIGN
// ======================================================

export async function saveFlyerDesign(
  input: SaveFlyerDesignInput,
): Promise<SaveFlyerDesignResult> {
  const {
    projectId,
    draftId,
    generationId,
  } = input;

  // Use the generation ID as the document ID.
  // This prevents duplicate records for one generation.

  const designId = validateIdentifier(
    generationId,
    "generation ID",
  );

  const projectRef = getProjectRef(projectId);

  const draftRef = getDraftRef(
    projectId,
    draftId,
  );

  const designRef = getDesignRef(
    projectId,
    draftId,
    designId,
  );

  const historyRef = getHistoryRef(
    projectId,
    draftId,
  );

  const now = new Date().toISOString();

  return db.runTransaction(async (transaction) => {
    // --------------------------------------------------
    // A. Read all required documents
    // --------------------------------------------------

    const [
      projectSnapshot,
      draftSnapshot,
      designSnapshot,
      historySnapshot,
    ] = await Promise.all([
      transaction.get(projectRef),

      transaction.get(draftRef),

      transaction.get(designRef),

      transaction.get(historyRef),
    ]);

    if (!projectSnapshot.exists) {
      throw new AppError(
        "LBL project not found.",
        404,
      );
    }

    if (!draftSnapshot.exists) {
      throw new AppError(
        "Generated flyer draft not found.",
        404,
      );
    }

    // --------------------------------------------------
    // B. Prevent duplicate generations
    // --------------------------------------------------

    if (designSnapshot.exists) {
      const existingDesign = parseStoredDesign(
        designSnapshot.data(),
        projectId,
        draftId,
        designId,
      );

      if (
        existingDesign.sourceFingerprint !==
          input.sourceFingerprint ||
        existingDesign.visualFingerprint !==
          input.visualFingerprint ||
        existingDesign.mode !== input.mode ||
        existingDesign.previousDesignId !==
          input.previousDesignId
      ) {
        throw new AppError(
          "Generation ID is already associated with another design.",
          409,
        );
      }

      return {
        design: existingDesign,

        created: false,
      };
    }

    // --------------------------------------------------
    // C. Verify source draft timestamp
    // --------------------------------------------------

    const currentDraftUpdatedAt =
      draftSnapshot.data()?.updatedAt;

    if (
      currentDraftUpdatedAt !==
      input.sourceDraftUpdatedAt
    ) {
      throw new AppError(
        "The source draft has changed. Generate a new design.",
        409,
      );
    }

    // --------------------------------------------------
    // D. Read design history
    // --------------------------------------------------

    const history = historySnapshot.exists
      ? parseStoredHistory(
          historySnapshot.data(),
          projectId,
          draftId,
        )
      : createEmptyHistoryState(
          projectId,
          draftId,
          now,
        );

    // --------------------------------------------------
    // E. Verify previous design during regeneration
    // --------------------------------------------------

    if (input.mode === "regenerate") {
      if (
        !input.previousDesignId ||
        !input.similarity
      ) {
        throw new AppError(
          "Regeneration requires a previous saved design.",
          400,
        );
      }

      const previousRef = getDesignRef(
        projectId,
        draftId,
        input.previousDesignId,
      );

      const previousSnapshot =
        await transaction.get(previousRef);

      if (!previousSnapshot.exists) {
        throw new AppError(
          "Previous flyer design not found.",
          404,
        );
      }

      const previousDesign = parseStoredDesign(
        previousSnapshot.data(),
        projectId,
        draftId,
        previousSnapshot.id,
      );

      if (
        previousDesign.sourceFingerprint !==
          input.sourceFingerprint ||
        previousDesign.sourceDraftUpdatedAt !==
          input.sourceDraftUpdatedAt
      ) {
        throw new AppError(
          "The previous design belongs to an outdated source.",
          409,
        );
      }

      if (
        previousDesign.generationId !==
        input.similarity.previousGenerationId
      ) {
        throw new AppError(
          "Previous design generation ID mismatch.",
          409,
        );
      }
    }

    // --------------------------------------------------
    // F. Create the next design version
    // --------------------------------------------------

    const versionNumber =
      history.latestVersionNumber + 1;

    const design = validateSavedFlyerDesign({
      ...input,

      schemaVersion: 1,

      designId,

      versionNumber,

      createdAt: now,
    });

    validateDocumentSize(design);

    // --------------------------------------------------
    // G. Update history metadata
    // --------------------------------------------------

    const updatedHistory =
      validateFlyerDesignHistoryState({
        ...history,

        totalDesigns:
          history.totalDesigns + 1,

        latestVersionNumber: versionNumber,

        latestDesignId: designId,

        // Preserve existing user selection.
        activeDesignId: history.activeDesignId,

        updatedAt: now,
      });

    // --------------------------------------------------
    // H. Commit both writes together
    // --------------------------------------------------

    transaction.create(
      designRef,
      design,
    );

    transaction.set(
      historyRef,
      updatedHistory,
    );

    return {
      design,

      created: true,
    };
  });
}

// ======================================================
// 11. GET SINGLE SAVED DESIGN
// ======================================================

export async function getFlyerDesign(
  projectId: string,
  draftId: string,
  designId: string,
): Promise<SavedFlyerDesign> {
  await ensureDraftExists(
    projectId,
    draftId,
  );

  const snapshot = await getDesignRef(
    projectId,
    draftId,
    designId,
  ).get();

  if (!snapshot.exists) {
    throw new AppError(
      "Flyer design not found.",
      404,
    );
  }

  return parseStoredDesign(
    snapshot.data(),
    projectId,
    draftId,
    designId,
  );
}

// ======================================================
// 12. LIST SAVED DESIGNS
// ======================================================

export async function listFlyerDesigns(
  projectId: string,
  draftId: string,
  options: ListFlyerDesignsOptions = {},
): Promise<FlyerDesignListResult> {
  await ensureDraftExists(
    projectId,
    draftId,
  );

  const limit = options.limit ?? 20;

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > MAX_LIST_LIMIT
  ) {
    throw new AppError(
      `Design list limit must be between 1 and ${MAX_LIST_LIMIT}.`,
      400,
    );
  }

  let query = getDesignsCollection(
    projectId,
    draftId,
  ).orderBy(
    "versionNumber",
    "desc",
  );

  if (options.beforeVersion !== undefined) {
    if (
      !Number.isInteger(
        options.beforeVersion,
      ) ||
      options.beforeVersion < 1
    ) {
      throw new AppError(
        "Invalid design version cursor.",
        400,
      );
    }

    query = query.startAfter(
      options.beforeVersion,
    );
  }

  const snapshot = await query
    .limit(limit + 1)
    .get();

  const hasMore =
    snapshot.docs.length > limit;

  const designs = snapshot.docs
    .slice(0, limit)
    .map((document) =>
      parseStoredDesign(
        document.data(),
        projectId,
        draftId,
        document.id,
      ),
    );

  const lastDesign =
    designs[designs.length - 1];

  return {
    designs,

    hasMore,

    nextBeforeVersion:
      hasMore && lastDesign
        ? lastDesign.versionNumber
        : null,
  };
}

// ======================================================
// 13. GET DESIGN HISTORY STATE
// ======================================================

export async function getFlyerDesignHistoryState(
  projectId: string,
  draftId: string,
): Promise<FlyerDesignHistoryState | null> {
  await ensureDraftExists(
    projectId,
    draftId,
  );

  const snapshot = await getHistoryRef(
    projectId,
    draftId,
  ).get();

  if (!snapshot.exists) {
    return null;
  }

  return parseStoredHistory(
    snapshot.data(),
    projectId,
    draftId,
  );
}

// ======================================================
// 14. GET LATEST DESIGN
// ======================================================

export async function getLatestFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<SavedFlyerDesign | null> {
  const history =
    await getFlyerDesignHistoryState(
      projectId,
      draftId,
    );

  if (!history?.latestDesignId) {
    return null;
  }

  return getFlyerDesign(
    projectId,
    draftId,
    history.latestDesignId,
  );
}

// ======================================================
// 15. GET SELECTED DESIGN
// ======================================================

export async function getActiveFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<SavedFlyerDesign | null> {
  const history =
    await getFlyerDesignHistoryState(
      projectId,
      draftId,
    );

  if (!history?.activeDesignId) {
    return null;
  }

  return getFlyerDesign(
    projectId,
    draftId,
    history.activeDesignId,
  );
}

// ======================================================
// 16. SELECT ACTIVE DESIGN
// ======================================================

export async function setActiveFlyerDesign(
  projectId: string,
  draftId: string,
  designId: string,
  source: FlyerDesignSourceIdentity,
): Promise<SavedFlyerDesign> {
  const projectRef = getProjectRef(projectId);

  const draftRef = getDraftRef(
    projectId,
    draftId,
  );

  const designRef = getDesignRef(
    projectId,
    draftId,
    designId,
  );

  const historyRef = getHistoryRef(
    projectId,
    draftId,
  );

  return db.runTransaction(async (transaction) => {
    const [
      projectSnapshot,
      draftSnapshot,
      designSnapshot,
      historySnapshot,
    ] = await Promise.all([
      transaction.get(projectRef),

      transaction.get(draftRef),

      transaction.get(designRef),

      transaction.get(historyRef),
    ]);

    if (!projectSnapshot.exists) {
      throw new AppError(
        "LBL project not found.",
        404,
      );
    }

    if (!draftSnapshot.exists) {
      throw new AppError(
        "Generated flyer draft not found.",
        404,
      );
    }

    if (!designSnapshot.exists) {
      throw new AppError(
        "Flyer design not found.",
        404,
      );
    }

    if (!historySnapshot.exists) {
      throw new AppError(
        "Design history not found.",
        409,
      );
    }

    const design = parseStoredDesign(
      designSnapshot.data(),
      projectId,
      draftId,
      designId,
    );

    const history = parseStoredHistory(
      historySnapshot.data(),
      projectId,
      draftId,
    );

    // Prevent selecting an outdated design.

    if (
      draftSnapshot.data()?.updatedAt !==
        source.sourceDraftUpdatedAt ||
      design.sourceDraftUpdatedAt !==
        source.sourceDraftUpdatedAt ||
      design.sourceFingerprint !==
        source.sourceFingerprint
    ) {
      throw new AppError(
        "This design is outdated. Generate a design using the latest source.",
        409,
      );
    }

    const updatedHistory =
      validateFlyerDesignHistoryState({
        ...history,

        activeDesignId: designId,

        updatedAt: new Date().toISOString(),
      });

    transaction.set(
      historyRef,
      updatedHistory,
    );

    return design;
  });
}

// ======================================================
// 17. CLEAR ACTIVE DESIGN
// ======================================================

export async function clearActiveFlyerDesign(
  projectId: string,
  draftId: string,
): Promise<void> {
  const projectRef = getProjectRef(projectId);

  const draftRef = getDraftRef(
    projectId,
    draftId,
  );

  const historyRef = getHistoryRef(
    projectId,
    draftId,
  );

  await db.runTransaction(async (transaction) => {
    const [
      projectSnapshot,
      draftSnapshot,
      historySnapshot,
    ] = await Promise.all([
      transaction.get(projectRef),

      transaction.get(draftRef),

      transaction.get(historyRef),
    ]);

    if (
      !projectSnapshot.exists ||
      !draftSnapshot.exists
    ) {
      throw new AppError(
        "Project or flyer draft not found.",
        404,
      );
    }

    if (!historySnapshot.exists) {
      return;
    }

    const history = parseStoredHistory(
      historySnapshot.data(),
      projectId,
      draftId,
    );

    transaction.set(
      historyRef,

      validateFlyerDesignHistoryState({
        ...history,

        activeDesignId: null,

        updatedAt: new Date().toISOString(),
      }),
    );
  });
}