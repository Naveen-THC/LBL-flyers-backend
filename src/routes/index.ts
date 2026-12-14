import { Router } from "express";

import dashboardRoutes from "../modules/dashboard/dashboard.routes";
import lblRoutes from "../modules/lbl/lbl.routes";
import aiContentRoutes from "../modules/ai-content/ai-content.routes";
import contentAnalysisRoutes from "../modules/content-analysis/content-analysis.routes";
import flyerAssetsRoutes from "../modules/flyer-assets/flyer-assets.routes";

const router = Router();

// Dashboard routes.
router.use("/test", dashboardRoutes);

// LBL project routes.
router.use("/v1/lbl-projects", lblRoutes);

// AI Content routes.
router.use("/v1/ai-content", aiContentRoutes);

// Flyer Assets routes.
// Preserve existing frontend API compatibility.
router.use("/v1/ai-content", flyerAssetsRoutes);

// Content Analysis routes.
router.use("/v1/content-analysis", contentAnalysisRoutes);

export default router;