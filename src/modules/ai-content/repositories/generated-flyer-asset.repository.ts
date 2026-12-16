
import { randomUUID } from "node:crypto";

import { db, storage } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";

import {
  getGeneratedFlyerDraft,
} from "./generated-flyer-draft.repository";

import type {
  AssignFlyerAssetPageInput,
} from "../schemas/flyer-asset.schema";

const projectsCollection = db.collection("lbl_projects");

const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const getAssetCollection = (
  projectId: string,
  draftId: string,
) =>
  projectsCollection
    .doc(projectId)
    .collection("generated_flyer_drafts")
    .doc(draftId)
    .collection("assets");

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

const validateImage = (file: Express.Multer.File) => {
  if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
    throw new AppError(
      "Only JPG, PNG and WEBP images are allowed.",
      400,
    );
  }

  if (file.size > MAX_IMAGE_SIZE) {
    throw new AppError(
      "Each image must be 10 MB or smaller.",
      413,
    );
  }
};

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

async function getDraftPageCount(
  projectId: string,
  draftId: string,
): Promise<number> {
  const draft = await getGeneratedFlyerDraft(projectId, draftId);

  if (!draft) {
    throw new AppError("Generated flyer draft not found.", 404);
  }

  const pageCount = draft.flyerContent.pageSettings?.pageCount;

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
  const pageCount = await getDraftPageCount(projectId, draftId);

  validateImage(file);

  const assetRef = getAssetCollection(projectId, draftId).doc();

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
    await storageFile.delete({ ignoreNotFound: true });
    throw error;
  }

  return toAssetResponse(projectId, draftId, assetData);
}

// List all images belonging to one generated draft.
export async function getGeneratedFlyerAssets(
  projectId: string,
  draftId: string,
) {
  await getDraftPageCount(projectId, draftId);

  const snapshot = await getAssetCollection(projectId, draftId)
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) =>
    toAssetResponse(projectId, draftId, document.data()),
  );
}

// Get one image's metadata.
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
    throw new AppError("Generated flyer draft not found.", 404);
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
  const pageCount = await getDraftPageCount(projectId, draftId);

  validatePageNumber(input.pageNumber, pageCount);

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

// Delete one image and its Storage object.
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
      .delete({ ignoreNotFound: true });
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
        .delete({ ignoreNotFound: true });
    }
  }
}
