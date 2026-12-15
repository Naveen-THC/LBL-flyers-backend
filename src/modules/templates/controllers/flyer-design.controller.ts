import type {
  Request,
  Response,
} from "express";

import { AppError } from "../../../shared/errors";

import {
  flyerDesignParamsSchema,
  flyerDesignIdParamsSchema,
  generateFlyerDesignBodySchema,
  regenerateFlyerDesignBodySchema,
  listFlyerDesignsQuerySchema,
} from "../schemas/design-request.schema";

import {
  generateSavedFlyerDesign,
  regenerateSavedFlyerDesign,
} from "../services/flyer-design-generation.service";

import {
  getSavedFlyerDesignDetails,
  listSavedFlyerDesigns,
  getLatestSavedFlyerDesign,
  getCurrentActiveFlyerDesign,
  selectSavedFlyerDesign,
  deselectSavedFlyerDesign,
  getSavedFlyerDesignHistory,
} from "../services/flyer-design-storage.service";

// ======================================================
// 1. REQUEST CANCELLATION
// ======================================================

function createRequestCancellation(
  res: Response,
) {
  const controller = new AbortController();

  const onClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };

  res.once("close", onClose);

  if (res.destroyed) {
    controller.abort();
  }

  return {
    signal: controller.signal,

    cleanup: () => {
      res.removeListener("close", onClose);
    },
  };
}

// ======================================================
// 2. GENERATE DESIGN
// ======================================================

export const generateFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const params =
      flyerDesignParamsSchema.parse(
        req.params,
      );

    const body =
      generateFlyerDesignBodySchema.parse(
        req.body ?? {},
      );

    const cancellation =
      createRequestCancellation(res);

    try {
      const result =
        await generateSavedFlyerDesign({
          ...params,

          preferences: body.preferences,

          signal: cancellation.signal,
        });

      if (cancellation.signal.aborted) {
        return;
      }

      res.status(result.created ? 201 : 200).json({
        success: true,

        message:
          "Flyer design generated successfully.",

        data: result,
      });
    } finally {
      cancellation.cleanup();
    }
  };

// ======================================================
// 3. REGENERATE DESIGN
// ======================================================

export const regenerateFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const params =
      flyerDesignIdParamsSchema.parse(
        req.params,
      );

    const body =
      regenerateFlyerDesignBodySchema.parse(
        req.body ?? {},
      );

    const cancellation =
      createRequestCancellation(res);

    try {
      const result =
        await regenerateSavedFlyerDesign({
          ...params,

          preferences: body.preferences,

          signal: cancellation.signal,
        });

      if (cancellation.signal.aborted) {
        return;
      }

      res.status(result.created ? 201 : 200).json({
        success: true,

        message:
          "Flyer design regenerated successfully.",

        data: result,
      });
    } finally {
      cancellation.cleanup();
    }
  };

// ======================================================
// 4. LIST DESIGNS
// ======================================================

export const listFlyerDesignsController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
    } = flyerDesignParamsSchema.parse(
      req.params,
    );

    const query =
      listFlyerDesignsQuerySchema.safeParse(
        req.query,
      );

    if (!query.success) {
      throw new AppError(
        "Invalid design pagination parameters.",
        400,
      );
    }

    const result = await listSavedFlyerDesigns(
      projectId,

      draftId,

      query.data,
    );

    res.status(200).json({
      success: true,

      message:
        "Flyer designs retrieved successfully.",

      data: result,
    });
  };

// ======================================================
// 5. GET SPECIFIC DESIGN
// ======================================================

export const getFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
      designId,
    } = flyerDesignIdParamsSchema.parse(
      req.params,
    );

    const result =
      await getSavedFlyerDesignDetails(
        projectId,

        draftId,

        designId,
      );

    res.status(200).json({
      success: true,

      message:
        "Flyer design retrieved successfully.",

      data: result,
    });
  };

// ======================================================
// 6. GET LATEST DESIGN
// ======================================================

export const getLatestFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
    } = flyerDesignParamsSchema.parse(
      req.params,
    );

    const result =
      await getLatestSavedFlyerDesign(
        projectId,

        draftId,
      );

    res.status(200).json({
      success: true,

      message: result
        ? "Latest flyer design retrieved successfully."
        : "No saved flyer design found.",

      data: result,
    });
  };

// ======================================================
// 7. GET ACTIVE DESIGN
// ======================================================

export const getActiveFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
    } = flyerDesignParamsSchema.parse(
      req.params,
    );

    const result =
      await getCurrentActiveFlyerDesign(
        projectId,

        draftId,
      );

    res.status(200).json({
      success: true,

      message: result
        ? "Active flyer design retrieved successfully."
        : "No current active flyer design found.",

      data: result,
    });
  };

// ======================================================
// 8. GET DESIGN HISTORY
// ======================================================

export const getFlyerDesignHistoryController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
    } = flyerDesignParamsSchema.parse(
      req.params,
    );

    const result =
      await getSavedFlyerDesignHistory(
        projectId,

        draftId,
      );

    res.status(200).json({
      success: true,

      message:
        "Flyer design history retrieved successfully.",

      data: result,
    });
  };

// ======================================================
// 9. SELECT DESIGN
// ======================================================

export const selectFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
      designId,
    } = flyerDesignIdParamsSchema.parse(
      req.params,
    );

    const result =
      await selectSavedFlyerDesign(
        projectId,

        draftId,

        designId,
      );

    res.status(200).json({
      success: true,

      message:
        "Flyer design selected successfully.",

      data: result,
    });
  };

// ======================================================
// 10. CLEAR ACTIVE DESIGN
// ======================================================

export const clearActiveFlyerDesignController =
  async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const {
      projectId,
      draftId,
    } = flyerDesignParamsSchema.parse(
      req.params,
    );

    await deselectSavedFlyerDesign(
      projectId,

      draftId,
    );

    res.status(200).json({
      success: true,

      message:
        "Active flyer design selection cleared.",

      data: null,
    });
  };