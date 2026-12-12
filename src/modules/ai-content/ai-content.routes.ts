
import { Router } from "express";

import {
  generateFlyerContentController,
  getProjectFlyerDraftsController,
  getProjectFlyerDraftController,
  updateProjectFlyerDraftController,
  deleteProjectFlyerDraftController,
  regenerateFlyerSectionController,
  listFlyerDraftVersionsController,
  getFlyerDraftVersionController,
  restoreFlyerDraftVersionController,
} from "./controllers";

import {
  generateFlyerContentParamsSchema,
  flyerDraftParamsSchema,
  updateFlyerDraftSchema,
  regenerateFlyerSectionParamsSchema,
  regenerateFlyerSectionBodySchema,
  flyerDraftVersionParamsSchema,
  flyerDraftVersionsParamsSchema,
} from "./schemas";

import {
  validateBody,
  validateParams,
} from "../../middleware";

import multer from "multer";
import { AppError } from "../../shared/errors";

import {
  uploadFlyerAssetsController,
  getFlyerAssetsController,
  getFlyerAssetController,
  downloadFlyerAssetController,
  assignFlyerAssetPageController,
  deleteFlyerAssetController,
} from "./controllers/flyer-asset.controller";

import {
  assignFlyerAssetPageSchema,
} from "./schemas/flyer-asset.schema";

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

// Generate and save flyer content.
router.post(
  "/projects/:projectId/generate",
  validateParams(generateFlyerContentParamsSchema),
  generateFlyerContentController,
);

// Get all project drafts.
router.get(
  "/projects/:projectId/drafts",
  validateParams(generateFlyerContentParamsSchema),
  getProjectFlyerDraftsController,
);

// Get one draft.
router.get(
  "/projects/:projectId/drafts/:draftId",
  validateParams(flyerDraftParamsSchema),
  getProjectFlyerDraftController,
);

// Update draft.
router.patch(
  "/projects/:projectId/drafts/:draftId",
  validateParams(flyerDraftParamsSchema),
  validateBody(updateFlyerDraftSchema),
  updateProjectFlyerDraftController,
);

// Delete draft.
router.delete(
  "/projects/:projectId/drafts/:draftId",
  validateParams(flyerDraftParamsSchema),
  deleteProjectFlyerDraftController,
);

// Upload images to a generated flyer draft.
router.post(
  "/projects/:projectId/drafts/:draftId/assets",
  validateParams(flyerDraftParamsSchema),
  uploadFlyerImages.array("images", 20),
  uploadFlyerAssetsController,
);

// List images belonging to a generated draft.
router.get(
  "/projects/:projectId/drafts/:draftId/assets",
  validateParams(flyerDraftParamsSchema),
  getFlyerAssetsController,
);

// Get one image's metadata.
router.get(
  "/projects/:projectId/drafts/:draftId/assets/:assetId",
  validateParams(flyerDraftParamsSchema),
  getFlyerAssetController,
);

// View/download one image.
router.get(
  "/projects/:projectId/drafts/:draftId/assets/:assetId/download",
  validateParams(flyerDraftParamsSchema),
  downloadFlyerAssetController,
);

// Assign or unassign an image to a page.
router.patch(
  "/projects/:projectId/drafts/:draftId/assets/:assetId/page",
  validateParams(flyerDraftParamsSchema),
  validateBody(assignFlyerAssetPageSchema),
  assignFlyerAssetPageController,
);

// Delete one image.
router.delete(
  "/projects/:projectId/drafts/:draftId/assets/:assetId",
  validateParams(flyerDraftParamsSchema),
  deleteFlyerAssetController,
);

// Regenerate one section.
router.post(
  "/projects/:projectId/drafts/:draftId/sections/:sectionIndex/regenerate",
  validateParams(regenerateFlyerSectionParamsSchema),
  validateBody(regenerateFlyerSectionBodySchema),
  regenerateFlyerSectionController,
);

// Get draft version history.
router.get(
  "/projects/:projectId/drafts/:draftId/versions",
  validateParams(flyerDraftVersionsParamsSchema),
  listFlyerDraftVersionsController,
);

// Get a specific version.
router.get(
  "/projects/:projectId/drafts/:draftId/versions/:versionId",
  validateParams(flyerDraftVersionParamsSchema),
  getFlyerDraftVersionController,
);

// Restore an older version.
router.post(
  "/projects/:projectId/drafts/:draftId/versions/:versionId/restore",
  validateParams(flyerDraftVersionParamsSchema),
  restoreFlyerDraftVersionController,
);

export default router;
