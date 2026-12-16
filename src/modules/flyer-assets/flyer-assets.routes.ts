import { Router } from "express";
import multer from "multer";

import { AppError } from "../../shared/errors";

import {
  validateBody,
  validateParams,
} from "../../middleware";

import {
  flyerDraftParamsSchema,
} from "../ai-content/schemas/flyer-draft.schema";

import {
  assignFlyerAssetPageSchema,
  flyerAssetParamsSchema,
} from "./schemas";

import {
  uploadFlyerAssetsController,
  getFlyerAssetsController,
  getFlyerAssetController,
  downloadFlyerAssetController,
  assignFlyerAssetPageController,
  deleteFlyerAssetController,
  replaceFlyerAssetController,
} from "./controllers";

const router = Router();

const uploadFlyerImages = multer({
  storage: multer.memoryStorage(),

  limits: {
    files: 20,
    fileSize: 10 * 1024 * 1024,
  },

  fileFilter: (_req, file, callback) => {
    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new AppError(
          "Only JPG, PNG and WEBP images are allowed.",
          400,
        ),
      );
    }

    callback(null, true);
  },
});

// Upload images.
router.post(
  "/projects/:projectId/drafts/:draftId/assets",
  validateParams(flyerDraftParamsSchema),
  uploadFlyerImages.array("images", 20),
  uploadFlyerAssetsController,
);

// Get all images.
router.get(
  "/projects/:projectId/drafts/:draftId/assets",
  validateParams(flyerDraftParamsSchema),
  getFlyerAssetsController,
);

// Get one image.
router.get(
  "/projects/:projectId/drafts/:draftId/assets/:assetId",
  validateParams(flyerAssetParamsSchema),
  getFlyerAssetController,
);

// Download or preview an image.
router.get(
  "/projects/:projectId/drafts/:draftId/assets/:assetId/download",
  validateParams(flyerAssetParamsSchema),
  downloadFlyerAssetController,
);

// Assign or unassign an image.
router.patch(
  "/projects/:projectId/drafts/:draftId/assets/:assetId/page",
  validateParams(flyerAssetParamsSchema),
  validateBody(assignFlyerAssetPageSchema),
  assignFlyerAssetPageController,
);

// Replace an image.
router.put(
  "/projects/:projectId/drafts/:draftId/assets/:assetId",
  validateParams(flyerAssetParamsSchema),
  uploadFlyerImages.single("image"),
  replaceFlyerAssetController,
);

// Delete an image.
router.delete(
  "/projects/:projectId/drafts/:draftId/assets/:assetId",
  validateParams(flyerAssetParamsSchema),
  deleteFlyerAssetController,
);

export default router;