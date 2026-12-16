import type {
  Request,
  Response,
} from "express";

import { AppError } from "../../../shared/errors";

import {
  flyerRenderParamsSchema,
  flyerExportQuerySchema,
} from "../schemas/render-request.schema";

import {
  savedFlyerExportParamsSchema,
  listFlyerExportsQuerySchema,
} from "../schemas/saved-flyer-export.schema";

import {
  generateAndSaveFlyerExport,
  getSavedFlyerExport,
  getSavedFlyerExports,
  downloadSavedFlyerExport,
  removeSavedFlyerExport,
} from "../services/flyer-export-storage.service";

// ======================================================
// 1. GENERATE AND SAVE EXPORT
// ======================================================

export async function saveFlyerExportController(
  req: Request,
  res: Response,
): Promise<void> {
  const params = flyerRenderParamsSchema.parse(
    req.params,
  );

  const body = flyerExportQuerySchema.safeParse(
    req.body,
  );

  if (!body.success) {
    throw new AppError(
      body.error.issues
        .map((issue) => issue.message)
        .join("; "),
      400,
    );
  }

  const result = await generateAndSaveFlyerExport({
    ...params,
    ...body.data,
  });

  res.status(201).json({
    success: true,

    message:
      "Flyer export generated and saved successfully.",

    data: result,
  });
}

// ======================================================
// 2. LIST SAVED EXPORTS
// ======================================================

export async function listSavedFlyerExportsController(
  req: Request,
  res: Response,
): Promise<void> {
  const params = flyerRenderParamsSchema.parse(
    req.params,
  );

  const query = listFlyerExportsQuerySchema.safeParse(
    req.query,
  );

  if (!query.success) {
    throw new AppError(
      "Invalid export history parameters.",
      400,
    );
  }

  const exports = await getSavedFlyerExports(
    params.projectId,
    params.draftId,
    params.designId,
    query.data.limit,
  );

  res.status(200).json({
    success: true,

    message: "Flyer export history retrieved.",

    data: {
      exports,

      count: exports.length,
    },
  });
}

// ======================================================
// 3. GET EXPORT DETAILS
// ======================================================

export async function getSavedFlyerExportController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    savedFlyerExportParamsSchema.parse(req.params);

  const result = await getSavedFlyerExport(
    params.projectId,
    params.draftId,
    params.designId,
    params.exportId,
  );

  res.status(200).json({
    success: true,

    message: "Saved flyer export retrieved.",

    data: result,
  });
}

// ======================================================
// 4. DOWNLOAD SAVED EXPORT
// ======================================================

export async function downloadSavedFlyerExportController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    savedFlyerExportParamsSchema.parse(req.params);

  const { record, buffer } =
    await downloadSavedFlyerExport(
      params.projectId,
      params.draftId,
      params.designId,
      params.exportId,
    );

  res.setHeader(
    "Content-Type",
    record.mimeType,
  );

  res.setHeader(
    "Content-Length",
    String(buffer.length),
  );

  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${record.fileName}"`,
  );

  res.setHeader(
    "Cache-Control",
    "no-store",
  );

  res.setHeader(
    "X-Content-Type-Options",
    "nosniff",
  );

  res.setHeader(
    "X-Review-Required",
    "true",
  );

  res.status(200).send(buffer);
}

// ======================================================
// 5. DELETE SAVED EXPORT
// ======================================================

export async function deleteSavedFlyerExportController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    savedFlyerExportParamsSchema.parse(req.params);

  await removeSavedFlyerExport(
    params.projectId,
    params.draftId,
    params.designId,
    params.exportId,
  );

  res.status(200).json({
    success: true,

    message: "Saved flyer export deleted successfully.",
  });
}