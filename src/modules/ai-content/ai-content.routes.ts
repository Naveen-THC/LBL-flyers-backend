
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

const router = Router();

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
