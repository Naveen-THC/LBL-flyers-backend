import { z } from "zod";

import {
  flyerRenderParamsSchema,
  flyerExportFormatSchema,
} from "./render-request.schema";

export const savedFlyerExportSchema = z.object({
  schemaVersion: z.literal(1),

  exportId: z.string().uuid(),

  projectId: z.string().min(1),

  draftId: z.string().min(1),

  designId: z.string().min(1),

  format: flyerExportFormatSchema,

  fileName: z.string().min(1).max(200),

  mimeType: z.enum([
    "application/pdf",
    "image/png",
    "image/jpeg",
  ]),

  storagePath: z.string().min(1),

  fileSize: z.number().int().positive(),

  contentHash: z.string().regex(/^[a-f0-9]{64}$/),

  sourceFingerprint: z.string().min(1),

  sourceDraftUpdatedAt: z.string().min(1),

  pageCount: z.number().int().min(2).max(20),

  pageNumber: z.number().int().min(1).max(20).nullable(),

  status: z.literal("draft"),

  reviewRequired: z.literal(true),

  createdAt: z.string().datetime(),
}).superRefine((value, ctx) => {
  const expectedMimeTypes = {
    pdf: "application/pdf",
    png: "image/png",
    jpeg: "image/jpeg",
  };

  if (value.mimeType !== expectedMimeTypes[value.format]) {
    ctx.addIssue({
      code: "custom",
      path: ["mimeType"],
      message: "Export format and MIME type do not match.",
    });
  }

  if (value.format === "pdf" && value.pageNumber !== null) {
    ctx.addIssue({
      code: "custom",
      path: ["pageNumber"],
      message: "PDF export must contain all pages.",
    });
  }

  if (
    value.format !== "pdf" &&
    (
      value.pageNumber === null ||
      value.pageNumber > value.pageCount
    )
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["pageNumber"],
      message: "Invalid image export page number.",
    });
  }
});

export const savedFlyerExportParamsSchema =
  flyerRenderParamsSchema.extend({
    exportId: z.string().uuid(),
  });

export const listFlyerExportsQuerySchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .default(20),
}).strict();

export type SavedFlyerExport = z.infer<
  typeof savedFlyerExportSchema
>;