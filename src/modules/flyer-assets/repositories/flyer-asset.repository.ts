
import { randomUUID } from "node:crypto";

import { db, storage } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";

import {
  getGeneratedFlyerDraft,
} from "../../ai-content/repositories/generated-flyer-draft.repository";

import type {
  AssignFlyerAssetPageInput,
} from "../schemas/flyer-asset.schema";

const projectsCollection = db.collection("lbl_projects");

// Get the asset collection belonging to a generated draft.
const getAssetCollection = (
  projectId: string,
  draftId: string,
) =>
  projectsCollection
    .doc(projectId)
    .collection("generated_flyer_drafts")
    .doc(draftId)
    .collection("assets");

// Generate a unique and safe Firebase Storage path.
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

// Validate the assigned flyer page number.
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

// Convert internal asset metadata into a public API response.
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
  createdAt: data.createdAt,
  updatedAt: data.updatedAt,
  downloadUrl:
    `/api/v1/ai-content/projects/${projectId}/drafts/` +
    `${draftId}/assets/${data.id}/download`,
});

// Retrieve and validate the generated draft page count.
async function getDraftPageCount(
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
    pageCount > 20
  ) {
    throw new AppError(
      "The generated flyer draft has invalid page settings.",
      409,
    );
  }

  return pageCount;
}

// Upload an image to a generated flyer draft.
export async function saveGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  file: Express.Multer.File,
) {
  await getDraftPageCount(projectId, draftId);

  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc();

  const storagePath = getStoragePath(
    projectId,
    draftId,
    file.originalname,
  );

  const storageFile = storage.file(storagePath);

  await storageFile.save(file.buffer, {
    metadata: {
      contentType: file.mimetype,
      metadata: {
        projectId,
        draftId,
        assetId: assetRef.id,
        originalFileName: file.originalname,
      },
    },
  });

  const now = new Date().toISOString();

  const assetData = {
    id: assetRef.id,
    projectId,
    draftId,
    fileName: file.originalname,
    fileType: file.mimetype,
    fileSize: file.size,
    pageNumber: null,
    storagePath,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await assetRef.create(assetData);
  } catch (error) {
    // Remove the uploaded file if Firestore creation fails.
    try {
      await storageFile.delete({
        ignoreNotFound: true,
      });
    } catch {
      // Preserve the original database error.
    }

    throw error;
  }

  return toAssetResponse(
    projectId,
    draftId,
    assetData,
  );
}

// List all images belonging to one generated draft.
export async function getGeneratedFlyerAssets(
  projectId: string,
  draftId: string,
) {
  await getDraftPageCount(projectId, draftId);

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

// Get one image's internal metadata.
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

  return snapshot.data()!;
}

// Assign or unassign an image to a flyer page.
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

  const updatedSnapshot = await assetRef.get();

  return toAssetResponse(
    projectId,
    draftId,
    updatedSnapshot.data()!,
  );
}

// Delete one image and its Firebase Storage object.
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

// Download one image as a Buffer.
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

// Remove all Storage files before deleting a generated draft.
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

// Replace an existing image while preserving its asset identity.
export async function replaceGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
  file: Express.Multer.File,
) {
  await getDraftPageCount(projectId, draftId);

  const assetRef = getAssetCollection(
    projectId,
    draftId,
  ).doc(assetId);

  const existingSnapshot = await assetRef.get();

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

  const newStorageFile = storage.file(
    newStoragePath,
  );

  // Upload the replacement before modifying existing metadata.
  await newStorageFile.save(file.buffer, {
    metadata: {
      contentType: file.mimetype,
      metadata: {
        projectId,
        draftId,
        assetId,
        originalFileName: file.originalname,
      },
    },
  });

  let oldStoragePath: string | undefined;

  try {
    // Update image metadata using a Firestore transaction.
    await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(
        assetRef,
      );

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
        fileSize: file.size,
        storagePath: newStoragePath,
        updatedAt: new Date().toISOString(),
      });
    });
  } catch (error) {
    // Remove the replacement if the transaction fails.
    try {
      await newStorageFile.delete({
        ignoreNotFound: true,
      });
    } catch {
      // Preserve the original transaction error.
    }

    throw error;
  }

  // Remove the previous image after a successful replacement.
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
      // The replacement succeeded.
      // Old Storage cleanup may require a retry.
    }
  }

  const updatedSnapshot = await assetRef.get();

  return toAssetResponse(
    projectId,
    draftId,
    updatedSnapshot.data()!,
  );
}
