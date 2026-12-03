
import { Router } from "express";

import dashboardRoutes from "../modules/dashboard/dashboard.routes";
import lblRoutes from "../modules/lbl/lbl.routes";

const router = Router();

// Dashboard routes
router.use("/test", dashboardRoutes);

// LBL project routes (API version 1)
router.use("/v1/lbl-projects", lblRoutes);

export default router;
