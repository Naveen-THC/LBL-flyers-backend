
import { Router } from "express";

import dashboardRoutes from "../modules/dashboard/dashboard.routes";
import lblRoutes from "../modules/lbl/lbl.routes";
import aiContentRoutes from "../modules/ai-content/ai-content.routes";

const router = Router();

// Dashboard routes
router.use("/test", dashboardRoutes);

// LBL project routes
router.use("/v1/lbl-projects", lblRoutes);

// AI Content routes
router.use("/v1/ai-content", aiContentRoutes);

export default router;
