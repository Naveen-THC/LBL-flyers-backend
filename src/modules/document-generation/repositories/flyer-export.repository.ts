import { db } from "../../../config/firebase";

import { AppError } from "../../../shared/errors";

import {
  savedFlyerExportSchema,
  type SavedFlyerExport,
} from "../schemas/saved-flyer-export.schema";

function getProjectRef(projectId: string) {
  return db
    .collection("lbl_projects")
    .doc(projectId);
}

function getDraftRef(
  projectId: string,
  draftId: string,
) {
  return getProjectRef(projectId)
    .collection("generated_flyer_drafts")
    .doc(draftId);
}

function getDesignRef(
  projectId: string,
  draftId: string,
  designId: string,
) {
  return getDraftRef(projectId, draftId)
    .collection("designs")
    .doc(designId);
}

function getExportsCollection(
  projectId: string,
  draftId: string,
  designId: string,
) {
  return getDesignRef(
    projectId,
    draftId,
    designId,
  ).collection("exports");
}

function parseExportRecord(
  data: unknown,
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
): SavedFlyerExport {
  const parsed =
    savedFlyerExportSchema.safeParse(data);

  if (!parsed.success) {
    throw new AppError(
      "Invalid stored export metadata.",
      500,
    );
  }

  const record = parsed.data;

  if (
    record.projectId !== projectId ||
    record.draftId !== draftId ||
    record.designId !== designId ||
    record.exportId !== exportId
  ) {
    throw new AppError(
      "Stored export identity mismatch.",
      500,
    );
  }

  return record;
}

// ======================================================
// 1. SAVE EXPORT
// ======================================================

export async function saveFlyerExportRecord(
  input: SavedFlyerExport,
): Promise<SavedFlyerExport> {
  const record = savedFlyerExportSchema.parse(input);

  const projectRef = getProjectRef(record.projectId);

  const draftRef = getDraftRef(
    record.projectId,
    record.draftId,
  );

  const designRef = getDesignRef(
    record.projectId,
    record.draftId,
    record.designId,
  );

  const exportRef = designRef
    .collection("exports")
    .doc(record.exportId);

  await db.runTransaction(async (transaction) => {
    const project = await transaction.get(projectRef);

    const draft = await transaction.get(draftRef);

    const design = await transaction.get(designRef);

    if (!project.exists || !draft.exists || !design.exists) {
      throw new AppError(
        "Project, draft or design was not found.",
        404,
      );
    }

    if (
      draft.data()?.updatedAt !==
      record.sourceDraftUpdatedAt
    ) {
      throw new AppError(
        "Flyer draft changed before export storage.",
        409,
      );
    }

    if (
      design.data()?.sourceFingerprint !==
      record.sourceFingerprint
    ) {
      throw new AppError(
        "Design source fingerprint mismatch.",
        409,
      );
    }

    transaction.create(exportRef, record);
  });

  return record;
}

// ======================================================
// 2. GET SAVED EXPORT
// ======================================================

export async function getFlyerExportRecord(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
): Promise<SavedFlyerExport> {
  const [project, draft, design, snapshot] =
    await Promise.all([
      getProjectRef(projectId).get(),

      getDraftRef(projectId, draftId).get(),

      getDesignRef(
        projectId,
        draftId,
        designId,
      ).get(),

      getExportsCollection(
        projectId,
        draftId,
        designId,
      ).doc(exportId).get(),
    ]);

  if (
    !project.exists ||
    !draft.exists ||
    !design.exists ||
    !snapshot.exists
  ) {
    throw new AppError(
      "Saved flyer export was not found.",
      404,
    );
  }

  return parseExportRecord(
    snapshot.data(),
    projectId,
    draftId,
    designId,
    exportId,
  );
}

// ======================================================
// 3. LIST EXPORT HISTORY
// ======================================================

export async function listFlyerExportRecords(
  projectId: string,
  draftId: string,
  designId: string,
  limit = 20,
): Promise<SavedFlyerExport[]> {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 50
  ) {
    throw new AppError(
      "Export history limit must be between 1 and 50.",
      400,
    );
  }

  const [project, draft, design] =
    await Promise.all([
      getProjectRef(projectId).get(),

      getDraftRef(projectId, draftId).get(),

      getDesignRef(
        projectId,
        draftId,
        designId,
      ).get(),
    ]);

  if (!project.exists || !draft.exists || !design.exists) {
    throw new AppError(
      "Project, draft or design was not found.",
      404,
    );
  }

  const snapshot = await getExportsCollection(
    projectId,
    draftId,
    designId,
  )
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();

  return snapshot.docs.map((document) =>
    parseExportRecord(
      document.data(),
      projectId,
      draftId,
      designId,
      document.id,
    ),
  );
}

// ======================================================
// 4. DELETE EXPORT RECORD
// ======================================================

export async function deleteFlyerExportRecord(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
): Promise<void> {
  await getExportsCollection(
    projectId,
    draftId,
    designId,
  ).doc(exportId).delete();
}