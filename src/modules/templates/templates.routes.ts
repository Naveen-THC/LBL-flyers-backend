import { Router } from "express";

import {
  validateBody,
  validateParams,
} from "../../middleware";

import {
  flyerDesignParamsSchema,
  flyerDesignIdParamsSchema,
  generateFlyerDesignBodySchema,
  regenerateFlyerDesignBodySchema,
} from "./schemas/design-request.schema";

import {
  generateFlyerDesignController,
  regenerateFlyerDesignController,
  listFlyerDesignsController,
  getFlyerDesignController,
  getLatestFlyerDesignController,
  getActiveFlyerDesignController,
  getFlyerDesignHistoryController,
  selectFlyerDesignController,
  clearActiveFlyerDesignController,
} from "./controllers";

const router = Router();

const basePath =
  "/projects/:projectId/drafts/:draftId/designs";

// ======================================================
// 1. GENERATE DESIGN
// ======================================================

router.post(
  `${basePath}/generate`,

  validateParams(flyerDesignParamsSchema),

  validateBody(generateFlyerDesignBodySchema),

  generateFlyerDesignController,
);

// ======================================================
// 2. REGENERATE DESIGN
// ======================================================

router.post(
  `${basePath}/:designId/regenerate`,

  validateParams(flyerDesignIdParamsSchema),

  validateBody(regenerateFlyerDesignBodySchema),

  regenerateFlyerDesignController,
);

// ======================================================
// 3. LIST DESIGNS
// ======================================================

router.get(
  basePath,

  validateParams(flyerDesignParamsSchema),

  listFlyerDesignsController,
);

// ======================================================
// 4. GET LATEST DESIGN
// ======================================================

router.get(
  `${basePath}/latest`,

  validateParams(flyerDesignParamsSchema),

  getLatestFlyerDesignController,
);

// ======================================================
// 5. GET ACTIVE DESIGN
// ======================================================

router.get(
  `${basePath}/active`,

  validateParams(flyerDesignParamsSchema),

  getActiveFlyerDesignController,
);

// ======================================================
// 6. GET DESIGN HISTORY
// ======================================================

router.get(
  `${basePath}/history`,

  validateParams(flyerDesignParamsSchema),

  getFlyerDesignHistoryController,
);

// ======================================================
// 7. GET SPECIFIC DESIGN
// ======================================================

router.get(
  `${basePath}/:designId`,

  validateParams(flyerDesignIdParamsSchema),

  getFlyerDesignController,
);

// ======================================================
// 8. SELECT DESIGN
// ======================================================

router.patch(
  `${basePath}/:designId/select`,

  validateParams(flyerDesignIdParamsSchema),

  selectFlyerDesignController,
);

// ======================================================
// 9. CLEAR ACTIVE SELECTION
// ======================================================

router.delete(
  `${basePath}/active`,

  validateParams(flyerDesignParamsSchema),

  clearActiveFlyerDesignController,
);

export default router;