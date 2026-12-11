
import type { Request, Response } from "express";

import { AppError } from "../../../shared/errors";
import { storage } from "../../../config/firebase";

import {
  saveGeneratedFlyerAsset,
  getGeneratedFlyerAssets,
  getGeneratedFlyerAsset,
  assignGeneratedFlyerAssetToPage,
  deleteGeneratedFlyerAsset,
} from "../repositories/generated-flyer-asset.repository";

const getParam = (value: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

// Upload user-provided images to a generated draft.
export async function uploadFlyerAssetsController(
  req: Request,
  res: Response,
): Promise<void> {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);

  const files = req.files as Express.Multer.File[] | undefined;

  if (!files?.length) {
    throw new AppError("Please select at least one image.", 400);
  }

  const uploaded = [];

  try {
    for (const file of files) {
      const asset = await saveGeneratedFlyerAsset(
        projectId,
        draftId,
        file,
      );

      uploaded.push(asset);
    }
  } catch (error) {
    // Roll back images uploaded earlier in this request.
    for (const asset of uploaded) {
      try {
        await deleteGeneratedFlyerAsset(
          projectId,
          draftId,
          asset.id,
        );
      } catch {
        // Preserve the original error.
      }
    }

    throw error;
  }

  res.status(201).json({
    success: true,
    message: "Flyer images uploaded successfully.",
    count: uploaded.length,
    data: uploaded,
  });
}

// List all images belonging to a draft.
export async function getFlyerAssetsController(
  req: Request,
  res: Response,
): Promise<void> {
  const assets = await getGeneratedFlyerAssets(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
  );

  res.status(200).json({
    success: true,
    count: assets.length,
    data: assets,
  });
}

// Get one image's metadata.
export async function getFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  const asset = await getGeneratedFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
  );

  if (!asset) {
    throw new AppError("Flyer image not found.", 404);
  }

  res.status(200).json({
    success: true,
    data: asset,
  });
}

// View or download an image.
export async function downloadFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);
  const assetId = getParam(req.params.assetId);

  const asset = await getGeneratedFlyerAsset(
    projectId,
    draftId,
    assetId,
  );

  if (!asset?.storagePath) {
    throw new AppError("Flyer image not found.", 404);
  }

  res.setHeader("Content-Type", asset.fileType);
  res.setHeader(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(asset.fileName)}`,
  );

  const stream = storage.file(asset.storagePath).createReadStream();

  stream.on("error", () => {
    if (!res.headersSent) {
      res.status(404).json({
        success: false,
        message: "Image could not be found in Firebase Storage.",
      });
    } else {
      res.destroy();
    }
  });

  stream.pipe(res);
}

// Assign or unassign an image to a page.
export async function assignFlyerAssetPageController(
  req: Request,
  res: Response,
): Promise<void> {
  const asset = await assignGeneratedFlyerAssetToPage(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
    req.body,
  );

  if (!asset) {
    throw new AppError("Flyer image not found.", 404);
  }

  res.status(200).json({
    success: true,
    message: asset.pageNumber
      ? `Image assigned to page ${asset.pageNumber}.`
      : "Image page assignment removed.",
    data: asset,
  });
}

// Delete one image.
export async function deleteFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  const deleted = await deleteGeneratedFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
  );

  if (!deleted) {
    throw new AppError("Flyer image not found.", 404);
  }

  res.status(200).json({
    success: true,
    message: "Flyer image deleted successfully.",
  });
}
