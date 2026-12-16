import { Router } from "express";

import {
  analyzeFlyerContentController,
} from "./controllers/analyze-flyer-content.controller";

const router = Router();

router.post(
  "/projects/:projectId/drafts/:draftId/analyze",
  analyzeFlyerContentController,
);

export default router;