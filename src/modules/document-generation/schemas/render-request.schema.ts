import { z } from "zod";

import {
  flyerDesignIdParamsSchema,
} from "../../templates/schemas/design-request.schema";

export const flyerRenderParamsSchema =
  flyerDesignIdParamsSchema;

export const flyerExportFormatSchema =
  z.enum([
    "pdf",
    "png",
    "jpeg",
  ]);

export const flyerExportQuerySchema = z
  .object({
    format: flyerExportFormatSchema,

    pageNumber: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .optional(),

    quality: z.coerce
      .number()
      .int()
      .min(1)
      .max(100)
      .optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (
      value.format === "pdf" &&
      value.pageNumber !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["pageNumber"],
        message:
          "PDF export includes all flyer pages.",
      });
    }

    if (
      value.format !== "pdf" &&
      value.pageNumber === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["pageNumber"],
        message:
          "Page number is required for image export.",
      });
    }

    if (
      value.format !== "jpeg" &&
      value.quality !== undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["quality"],
        message:
          "Quality is only supported for JPEG export.",
      });
    }
  });

export const flyerPreviewQuerySchema = z
  .object({
    pageNumber: z.coerce
      .number()
      .int()
      .min(1)
      .max(20)
      .default(1),
  })
  .strict();

export type FlyerRenderParams = z.infer<
  typeof flyerRenderParamsSchema
>;

export type FlyerExportQuery = z.infer<
  typeof flyerExportQuerySchema
>;

export type FlyerPreviewQuery = z.infer<
  typeof flyerPreviewQuerySchema
>;