import type { Request, Response } from "express";

import { storage } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";

import {
  uploadFlyerAssets,
  listFlyerAssets,
  getFlyerAsset,
  assignFlyerAssetPage,
  removeFlyerAsset,
  replaceFlyerAsset,
} from "../services";

const getParam = (value: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

// Upload images.
export async function uploadFlyerAssetsController(
  req: Request,
  res: Response,
): Promise<void> {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);

  const files =
    (req.files as Express.Multer.File[] | undefined) ?? [];

  const uploaded = await uploadFlyerAssets(
    projectId,
    draftId,
    files,
  );

  res.status(201).json({
    success: true,
    message: "Flyer images uploaded successfully.",
    count: uploaded.length,
    data: uploaded,
  });
}

// Get all images.
export async function getFlyerAssetsController(
  req: Request,
  res: Response,
): Promise<void> {
  const assets = await listFlyerAssets(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
  );

  res.status(200).json({
    success: true,
    count: assets.length,
    data: assets,
  });
}

// Get one image.
export async function getFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  const asset = await getFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
  );

  const { storagePath, ...publicAsset } = asset;

  res.status(200).json({
    success: true,
    data: publicAsset,
  });
}

// Download or preview an image.
export async function downloadFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  const asset = await getFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
  );

  if (!asset.storagePath) {
    throw new AppError(
      "Flyer image file not found.",
      404,
    );
  }

  res.setHeader("Content-Type", asset.fileType);

  res.setHeader(
    "Content-Disposition",
    `inline; filename*=UTF-8''${encodeURIComponent(asset.fileName)}`,
  );

  const stream = storage
    .file(asset.storagePath)
    .createReadStream();

  stream.on("error", () => {
    if (!res.headersSent) {
      res.removeHeader("Content-Disposition");
      res.removeHeader("Content-Type");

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

// Assign an image to a page.
export async function assignFlyerAssetPageController(
  req: Request,
  res: Response,
): Promise<void> {
  const asset = await assignFlyerAssetPage(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
    req.body,
  );

  res.status(200).json({
    success: true,
    message: asset.pageNumber
      ? `Image assigned to page ${asset.pageNumber}.`
      : "Image page assignment removed.",
    data: asset,
  });
}

// Delete an image.
export async function deleteFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  await removeFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
  );

  res.status(200).json({
    success: true,
    message: "Flyer image deleted successfully.",
  });
}

// Replace an existing flyer image.
export async function replaceFlyerAssetController(
  req: Request,
  res: Response,
): Promise<void> {
  if (!req.file) {
    throw new AppError(
      "Please select a replacement image.",
      400,
    );
  }

  const asset = await replaceFlyerAsset(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.assetId),
    req.file,
  );

  res.status(200).json({
    success: true,
    message: "Flyer image replaced successfully.",
    data: asset,
  });
}