import { Router } from "express";

import {
  validateParams,
} from "../../middleware";

import {
  flyerRenderParamsSchema,
} from "./schemas/render-request.schema";

import {
  savedFlyerExportParamsSchema,
} from "./schemas/saved-flyer-export.schema";

import {
  getFlyerHtmlPreviewController,
  getFlyerImagePreviewController,
  validateFlyerRenderController,
  exportFlyerController,
} from "./controllers/flyer-render.controller";

import {
  saveFlyerExportController,
  listSavedFlyerExportsController,
  getSavedFlyerExportController,
  downloadSavedFlyerExportController,
  deleteSavedFlyerExportController,
} from "./controllers/flyer-export.controller";

const router = Router();

const basePath =
  "/projects/:projectId/drafts/:draftId/designs/:designId";

// ======================================================
// EXISTING RENDERING ROUTES
// ======================================================

router.get(
  `${basePath}/preview/html`,
  validateParams(flyerRenderParamsSchema),
  getFlyerHtmlPreviewController,
);

router.get(
  `${basePath}/preview/image`,
  validateParams(flyerRenderParamsSchema),
  getFlyerImagePreviewController,
);

router.get(
  `${basePath}/validate`,
  validateParams(flyerRenderParamsSchema),
  validateFlyerRenderController,
);

router.get(
  `${basePath}/export`,
  validateParams(flyerRenderParamsSchema),
  exportFlyerController,
);

// ======================================================
// SAVED EXPORT ROUTES
// ======================================================

router.post(
  `${basePath}/exports`,
  validateParams(flyerRenderParamsSchema),
  saveFlyerExportController,
);

router.get(
  `${basePath}/exports`,
  validateParams(flyerRenderParamsSchema),
  listSavedFlyerExportsController,
);

router.get(
  `${basePath}/exports/:exportId/download`,
  validateParams(savedFlyerExportParamsSchema),
  downloadSavedFlyerExportController,
);

router.get(
  `${basePath}/exports/:exportId`,
  validateParams(savedFlyerExportParamsSchema),
  getSavedFlyerExportController,
);

router.delete(
  `${basePath}/exports/:exportId`,
  validateParams(savedFlyerExportParamsSchema),
  deleteSavedFlyerExportController,
);

export default router;