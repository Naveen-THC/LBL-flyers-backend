import { randomUUID } from "node:crypto";

import { db, storage } from "../../../config/firebase";

import { AppError } from "../../../shared/errors";

import {
  getGeneratedFlyerDraft,
} from "../../ai-content/repositories/generated-flyer-draft.repository";

import type {
  AssignFlyerAssetPageInput,
} from "../schemas/flyer-asset.schema";

import type {
  FlyerAssetFileInput,
  SaveFlyerAssetOptions,
} from "../types/image-generation.types";

const projectsCollection =
  db.collection("lbl_projects");

// ======================================================
// 1. ASSET COLLECTION
// ======================================================

const getAssetCollection = (
  projectId: string,
  draftId: string,
) =>
  projectsCollection
    .doc(projectId)
    .collection("generated_flyer_drafts")
    .doc(draftId)
    .collection("assets");

// ======================================================
// 2. STORAGE PATH
// ======================================================

const getStoragePath = (
  projectId: string,
  draftId: string,
  fileName: string,
) => {
  const safeFileName = fileName.replace(
    /[^a-zA-Z0-9._-]/g,
    "_",
  );

  return (
    `lbl-projects/${projectId}/generated-drafts/` +
    `${draftId}/assets/${randomUUID()}-${safeFileName}`
  );
};

// ======================================================
// 3. PAGE NUMBER VALIDATION
// ======================================================

const validatePageNumber = (
  pageNumber: number | null,
  pageCount: number,
) => {
  if (pageNumber === null) return;

  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1 ||
    pageNumber > pageCount
  ) {
    throw new AppError(
      `Page number must be between 1 and ${pageCount}.`,
      400,
    );
  }
};

// ======================================================
// 4. PUBLIC ASSET RESPONSE
// ======================================================

const toAssetResponse = (
  projectId: string,
  draftId: string,
  data: FirebaseFirestore.DocumentData,
) => ({
  id: data.id,

  projectId,

  draftId,

  fileName: data.fileName,

  fileType: data.fileType,

  fileSize: data.fileSize,

  pageNumber: data.pageNumber ?? null,

  // Backward compatibility for existing assets.

  source:
    data.source === "ai_generated"
      ? "ai_generated"
      : "user_uploaded",

  generation:
    data.source === "ai_generated"
      ? data.generation ?? null
      : null,

  reviewRequired: true,

  createdAt: data.createdAt,

  updatedAt: data.updatedAt,

  downloadUrl:
    `/api/v1/ai-content/projects/${projectId}/drafts/` +
    `${draftId}/assets/${data.id}/download`,
});

// ======================================================
// 5. GET DRAFT PAGE COUNT
// ======================================================

export async function getDraftPageCount(
  projectId: string,
  draftId: string,
): Promise<number> {
  const draft = await getGeneratedFlyerDraft(
    projectId,
    draftId,
  );

  if (!draft) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  const pageCount =
    draft.flyerContent.pageSettings?.pageCount;

  if (
    !Number.isInteger(pageCount) ||
    !pageCount ||
    pageCount < 2 ||
    pageCount > 20 ||
    pageCount % 2 !== 0
  ) {
    throw new AppError(
      "The generated flyer draft has invalid page settings.",
      409,
    );
  }

  return pageCount;
}

// ======================================================
// 6. SAVE UPLOADED OR GENERATED ASSET
// ======================================================

export async function saveGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  file: FlyerAssetFileInput,
  options: SaveFlyerAssetOptions = {},
) {
  const pageCount = await getDraftPageCount(
    projectId,
    draftId,
  );

  const pageNumber =
    options.pageNumber ?? null;

  validatePageNumber(
    pageNumber,
    pageCount,
  );

  const source = options.generation
    ? "ai_generated"
    : "user_uploaded";

  if (
    source === "ai_generated" &&
    pageNumber === null
  ) {
    throw new AppError(
      "AI-generated assets require a page assignment.",
      400,
    );
  }

  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc();

  const storagePath = getStoragePath(
    projectId,
    draftId,
    file.originalname,
  );

  const storageFile =
    storage.file(storagePath);

  const now = new Date().toISOString();

  const assetData = {
    id: assetRef.id,

    projectId,

    draftId,

    fileName: file.originalname,

    fileType: file.mimetype,

    fileSize: file.buffer.length,

    pageNumber,

    source,

    generation:
      options.generation ?? null,

    reviewRequired: true,

    storagePath,

    createdAt: now,

    updatedAt: now,
  };

  try {
    await storageFile.save(file.buffer, {
      metadata: {
        contentType: file.mimetype,

        metadata: {
          projectId,

          draftId,

          assetId: assetRef.id,

          originalFileName: file.originalname,

          source,
        },
      },
    });

    // Recheck draft existence and page assignment
    // after the storage upload.

    const latestPageCount =
      await getDraftPageCount(
        projectId,
        draftId,
      );

    validatePageNumber(
      pageNumber,
      latestPageCount,
    );

    await assetRef.create(assetData);

  } catch (error) {
    try {
      await storageFile.delete({
        ignoreNotFound: true,
      });
    } catch {
      // Preserve the original error.
    }

    throw error;
  }

  return toAssetResponse(
    projectId,
    draftId,
    assetData,
  );
}

// ======================================================
// 7. LIST ALL ASSETS
// ======================================================

export async function getGeneratedFlyerAssets(
  projectId: string,
  draftId: string,
) {
  await getDraftPageCount(
    projectId,
    draftId,
  );

  const snapshot = await getAssetCollection(
    projectId,
    draftId,
  )
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) =>
    toAssetResponse(
      projectId,
      draftId,
      document.data(),
    ),
  );
}

// ======================================================
// 8. GET ONE ASSET
// ======================================================

export async function getGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
) {
  const draft = await getGeneratedFlyerDraft(
    projectId,
    draftId,
  );

  if (!draft) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  const snapshot = await getAssetCollection(
    projectId,
    draftId,
  )
    .doc(assetId)
    .get();

  if (!snapshot.exists) {
    return null;
  }

  const data = snapshot.data()!;

  return {
    ...data,

    fileName: data.fileName,

    fileType: data.fileType,

    storagePath:
      typeof data.storagePath === "string"
        ? data.storagePath
        : null,

    source:
      data.source === "ai_generated"
        ? "ai_generated"
        : "user_uploaded",

    generation:
      data.source === "ai_generated"
        ? data.generation ?? null
        : null,

    reviewRequired: true,
  };
}

// ======================================================
// 9. ASSIGN OR UNASSIGN ASSET
// ======================================================

export async function assignGeneratedFlyerAssetToPage(
  projectId: string,
  draftId: string,
  assetId: string,
  input: AssignFlyerAssetPageInput,
) {
  const pageCount = await getDraftPageCount(
    projectId,
    draftId,
  );

  validatePageNumber(
    input.pageNumber,
    pageCount,
  );

  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc(assetId);

  const snapshot = await assetRef.get();

  if (!snapshot.exists) {
    return null;
  }

  await assetRef.update({
    pageNumber: input.pageNumber,

    updatedAt: new Date().toISOString(),
  });

  const updatedSnapshot =
    await assetRef.get();

  return toAssetResponse(
    projectId,
    draftId,
    updatedSnapshot.data()!,
  );
}

// ======================================================
// 10. DELETE ONE ASSET
// ======================================================

export async function deleteGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
): Promise<boolean> {
  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc(assetId);

  const snapshot = await assetRef.get();

  if (!snapshot.exists) {
    return false;
  }

  const assetData = snapshot.data();

  if (assetData?.storagePath) {
    await storage
      .file(assetData.storagePath)
      .delete({
        ignoreNotFound: true,
      });
  }

  await assetRef.delete();

  return true;
}

// ======================================================
// 11. DOWNLOAD ASSET
// ======================================================

export async function downloadGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
) {
  const asset = await getGeneratedFlyerAsset(
    projectId,
    draftId,
    assetId,
  );

  if (!asset?.storagePath) {
    return null;
  }

  const [buffer] = await storage
    .file(asset.storagePath)
    .download();

  return {
    fileName: asset.fileName,

    fileType: asset.fileType,

    buffer,
  };
}

// ======================================================
// 12. DELETE ALL ASSET STORAGE FILES
// ======================================================

export async function deleteAllGeneratedFlyerAssets(
  projectId: string,
  draftId: string,
): Promise<void> {
  const snapshot = await getAssetCollection(
    projectId,
    draftId,
  ).get();

  for (const document of snapshot.docs) {
    const assetData = document.data();

    if (assetData.storagePath) {
      await storage
        .file(assetData.storagePath)
        .delete({
          ignoreNotFound: true,
        });
    }
  }
}

// ======================================================
// 13. REPLACE EXISTING ASSET
// ======================================================

export async function replaceGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
  file: FlyerAssetFileInput,
) {
  await getDraftPageCount(
    projectId,
    draftId,
  );

  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc(assetId);

  const existingSnapshot =
    await assetRef.get();

  if (!existingSnapshot.exists) {
    throw new AppError(
      "Flyer image not found.",
      404,
    );
  }

  const newStoragePath = getStoragePath(
    projectId,
    draftId,
    file.originalname,
  );

  const newStorageFile =
    storage.file(newStoragePath);

  let oldStoragePath: string | undefined;

  try {
    await newStorageFile.save(file.buffer, {
      metadata: {
        contentType: file.mimetype,

        metadata: {
          projectId,

          draftId,

          assetId,

          originalFileName: file.originalname,

          source: "user_uploaded",
        },
      },
    });

    await db.runTransaction(
      async (transaction) => {
        const snapshot =
          await transaction.get(assetRef);

        if (!snapshot.exists) {
          throw new AppError(
            "Flyer image not found.",
            404,
          );
        }

        oldStoragePath =
          snapshot.data()?.storagePath;

        transaction.update(assetRef, {
          fileName: file.originalname,

          fileType: file.mimetype,

          fileSize: file.buffer.length,

          storagePath: newStoragePath,

          // A manually replaced image is now
          // considered a user-uploaded asset.

          source: "user_uploaded",

          generation: null,

          reviewRequired: true,

          updatedAt: new Date().toISOString(),
        });
      },
    );

  } catch (error) {
    try {
      await newStorageFile.delete({
        ignoreNotFound: true,
      });
    } catch {
      // Preserve the original error.
    }

    throw error;
  }

  if (
    oldStoragePath &&
    oldStoragePath !== newStoragePath
  ) {
    try {
      await storage
        .file(oldStoragePath)
        .delete({
          ignoreNotFound: true,
        });
    } catch {
      // Old storage cleanup may require a retry.
    }
  }

  const updatedSnapshot =
    await assetRef.get();

  return toAssetResponse(
    projectId,
    draftId,
    updatedSnapshot.data()!,
  );
}