import type {
  Request,
  Response,
} from "express";

import { AppError } from "../../../shared/errors";

import {
  flyerRenderParamsSchema,
  flyerExportQuerySchema,
  flyerPreviewQuerySchema,
} from "../schemas/render-request.schema";

import {
  generateFlyerHtmlPreview,
  generateFlyerImagePreview,
  exportFlyer,
} from "../services/flyer-render.service";

import type {
  FlyerExportResult,
} from "../types/flyer-export.types";

// ======================================================
// 1. SHARED RESPONSE HEADERS
// ======================================================

function sendFlyerFile(
  res: Response,
  result: FlyerExportResult,
  disposition: "inline" | "attachment",
): void {
  if (res.destroyed) {
    return;
  }

  res.setHeader(
    "Content-Type",
    result.mimeType,
  );

  res.setHeader(
    "Content-Length",
    String(result.fileSize),
  );

  res.setHeader(
    "Content-Disposition",
    `${disposition}; filename="${result.fileName}"`,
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

  res.setHeader(
    "X-Flyer-Page-Count",
    String(result.pageCount),
  );

  res.setHeader(
    "X-Render-Valid",
    String(result.validation.valid),
  );

  if (result.pageNumber !== null) {
    res.setHeader(
      "X-Flyer-Page-Number",
      String(result.pageNumber),
    );
  }

  res.status(200).send(result.buffer);
}

// ======================================================
// 2. HTML PREVIEW
// ======================================================

export async function getFlyerHtmlPreviewController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    flyerRenderParamsSchema.parse(
      req.params,
    );

  const result =
    await generateFlyerHtmlPreview(params);

  if (res.destroyed) {
    return;
  }

  res.setHeader(
    "Content-Type",
    "text/html; charset=utf-8",
  );

  res.setHeader(
    "Content-Security-Policy",
    "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline';",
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

  res.setHeader(
    "X-Flyer-Page-Count",
    String(result.pageCount),
  );

  res.setHeader(
    "X-Render-Valid",
    String(result.validation.valid),
  );

  res.status(200).send(result.html);
}

// ======================================================
// 3. IMAGE PREVIEW
// ======================================================

export async function getFlyerImagePreviewController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    flyerRenderParamsSchema.parse(
      req.params,
    );

  const query =
    flyerPreviewQuerySchema.safeParse(
      req.query,
    );

  if (!query.success) {
    throw new AppError(
      "Invalid flyer preview parameters.",
      400,
    );
  }

  const result =
    await generateFlyerImagePreview({
      ...params,

      pageNumber: query.data.pageNumber,
    });

  sendFlyerFile(
    res,
    result,
    "inline",
  );
}

// ======================================================
// 4. RENDER VALIDATION
// ======================================================

export async function validateFlyerRenderController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    flyerRenderParamsSchema.parse(
      req.params,
    );

  const result =
    await generateFlyerHtmlPreview(params);

  if (res.destroyed) {
    return;
  }

  res.setHeader(
    "Cache-Control",
    "no-store",
  );

  res.status(200).json({
    success: true,

    message:
      "Flyer rendering validation completed.",

    data: {
      pageCount: result.pageCount,

      validation: result.validation,

      reviewRequired: true,
    },
  });
}

// ======================================================
// 5. EXPORT FLYER
// ======================================================

export async function exportFlyerController(
  req: Request,
  res: Response,
): Promise<void> {
  const params =
    flyerRenderParamsSchema.parse(
      req.params,
    );

  const query =
    flyerExportQuerySchema.safeParse(
      req.query,
    );

  if (!query.success) {
    throw new AppError(
      query.error.issues
        .map((issue) => issue.message)
        .join("; "),
      400,
    );
  }

  const result = await exportFlyer({
    ...params,

    ...query.data,
  });

  sendFlyerFile(
    res,
    result,
    "attachment",
  );
}