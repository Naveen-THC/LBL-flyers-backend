import sharp from "sharp";

import { AppError } from "../../../shared/errors";

import {
  saveGeneratedFlyerAsset,
  getGeneratedFlyerAssets,
  getGeneratedFlyerAsset,
  assignGeneratedFlyerAssetToPage,
  deleteGeneratedFlyerAsset,
  deleteAllGeneratedFlyerAssets,
  replaceGeneratedFlyerAsset,
  downloadGeneratedFlyerAsset,
} from "../repositories/flyer-asset.repository";

import type {
  AssignFlyerAssetPageInput,
} from "../schemas/flyer-asset.schema";

import type {
  FlyerAssetFileInput,
  FlyerAssetGenerationMetadata,
} from "../types/image-generation.types";

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;

const MAX_IMAGE_PIXELS = 25_000_000;

const ALLOWED_IMAGE_TYPES: Record<
  string,
  string
> = {
  "image/jpeg": "jpeg",

  "image/png": "png",

  "image/webp": "webp",
};

// ======================================================
// 1. COMMON IMAGE VALIDATION
// ======================================================

export async function validateImage(
  file: FlyerAssetFileInput,
): Promise<void> {
  const expectedFormat =
    ALLOWED_IMAGE_TYPES[file.mimetype];

  if (!expectedFormat) {
    throw new AppError(
      "Only JPG, PNG and WEBP images are allowed.",
      400,
    );
  }

  if (!file.buffer?.length) {
    throw new AppError(
      "Image file is empty.",
      400,
    );
  }

  if (
    file.size > MAX_IMAGE_SIZE ||
    file.buffer.length > MAX_IMAGE_SIZE
  ) {
    throw new AppError(
      "Image size must not exceed 10 MB.",
      413,
    );
  }

  try {
    const image = sharp(file.buffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,

      failOn: "warning",
    });

    const metadata =
      await image.metadata();

    if (
      metadata.format !== expectedFormat ||
      !metadata.width ||
      !metadata.height ||
      (metadata.pages ?? 1) > 1
    ) {
      throw new Error(
        "Unsupported image.",
      );
    }

    await image.stats();

  } catch {
    throw new AppError(
      "Invalid, corrupted or unsupported image file.",
      400,
    );
  }
}

// ======================================================
// 2. UPLOAD USER IMAGES
// ======================================================

export async function uploadFlyerAssets(
  projectId: string,
  draftId: string,
  files: Express.Multer.File[],
) {
  if (!files.length) {
    throw new AppError(
      "Please select at least one image.",
      400,
    );
  }

  if (files.length > 20) {
    throw new AppError(
      "A maximum of 20 images can be uploaded at once.",
      400,
    );
  }

  for (const file of files) {
    await validateImage(file);
  }

  const uploaded = [];

  try {
    for (const file of files) {
      const asset =
        await saveGeneratedFlyerAsset(
          projectId,
          draftId,
          file,
        );

      uploaded.push(asset);
    }

    return uploaded;

  } catch (error) {
    for (const asset of uploaded) {
      try {
        await deleteGeneratedFlyerAsset(
          projectId,
          draftId,
          asset.id,
        );
      } catch {
        // Preserve original error.
      }
    }

    throw error;
  }
}

// ======================================================
// 3. SAVE AI-GENERATED IMAGE
// ======================================================

export async function saveAIGeneratedFlyerAsset(
  projectId: string,
  draftId: string,
  pageNumber: number,
  file: FlyerAssetFileInput,
  generation: FlyerAssetGenerationMetadata,
) {
  await validateImage(file);

  return saveGeneratedFlyerAsset(
    projectId,
    draftId,
    file,
    {
      pageNumber,

      generation,
    },
  );
}

// ======================================================
// 4. LIST ASSETS
// ======================================================

export async function listFlyerAssets(
  projectId: string,
  draftId: string,
) {
  return getGeneratedFlyerAssets(
    projectId,
    draftId,
  );
}

// ======================================================
// 5. GET ASSET
// ======================================================

export async function getFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
) {
  const asset = await getGeneratedFlyerAsset(
    projectId,
    draftId,
    assetId,
  );

  if (!asset) {
    throw new AppError(
      "Flyer image not found.",
      404,
    );
  }

  return asset;
}

// ======================================================
// 6. ASSIGN ASSET TO PAGE
// ======================================================

export async function assignFlyerAssetPage(
  projectId: string,
  draftId: string,
  assetId: string,
  input: AssignFlyerAssetPageInput,
) {
  const asset =
    await assignGeneratedFlyerAssetToPage(
      projectId,
      draftId,
      assetId,
      input,
    );

  if (!asset) {
    throw new AppError(
      "Flyer image not found.",
      404,
    );
  }

  return asset;
}

// ======================================================
// 7. REMOVE ASSET
// ======================================================

export async function removeFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
): Promise<void> {
  const deleted =
    await deleteGeneratedFlyerAsset(
      projectId,
      draftId,
      assetId,
    );

  if (!deleted) {
    throw new AppError(
      "Flyer image not found.",
      404,
    );
  }
}

// ======================================================
// 8. REMOVE ALL ASSETS
// ======================================================

export async function removeAllFlyerAssets(
  projectId: string,
  draftId: string,
): Promise<void> {
  await deleteAllGeneratedFlyerAssets(
    projectId,
    draftId,
  );
}

// ======================================================
// 9. REPLACE ASSET
// ======================================================

export async function replaceFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
  file: Express.Multer.File,
) {
  await validateImage(file);

  return replaceGeneratedFlyerAsset(
    projectId,
    draftId,
    assetId,
    file,
  );
}

// ======================================================
// 10. VALIDATE PAGE COUNT CHANGES
// ======================================================

export async function ensureFlyerAssetsFitPageCount(
  projectId: string,
  draftId: string,
  pageCount: number,
): Promise<void> {
  const assets =
    await getGeneratedFlyerAssets(
      projectId,
      draftId,
    );

  const invalidAssets = assets.filter(
    (asset) =>
      asset.pageNumber !== null &&
      asset.pageNumber > pageCount,
  );

  if (invalidAssets.length > 0) {
    throw new AppError(
      "Some images are assigned to pages outside the new page count. " +
        "Please reassign or unassign those images first.",
      409,
    );
  }
}

// ======================================================
// 11. DOWNLOAD ASSET
// ======================================================

export async function downloadFlyerAsset(
  projectId: string,
  draftId: string,
  assetId: string,
) {
  const asset =
    await downloadGeneratedFlyerAsset(
      projectId,
      draftId,
      assetId,
    );

  if (!asset) {
    throw new AppError(
      "Flyer image not found.",
      404,
    );
  }

  return asset;
}