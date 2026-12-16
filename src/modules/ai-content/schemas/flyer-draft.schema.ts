import { z } from "zod";

import {
  flyerContentBaseSchema,
} from "./flyer-content.schema";

// ======================================================
// 1. FLYER DRAFT PARAMETER SCHEMA
// ======================================================

export const flyerDraftParamsSchema = z.object({
  projectId: z
    .string()
    .trim()
    .min(1, "Project ID is required."),

  draftId: z
    .string()
    .trim()
    .min(1, "Draft ID is required."),
});

// ======================================================
// 2. UPDATE FLYER DRAFT SCHEMA
// ======================================================

export const updateFlyerDraftSchema =
  flyerContentBaseSchema
    .omit({
      status: true,

      reviewRequired: true,
    })
    .partial()
    .strict()
    .superRefine((data, ctx) => {
      // Reject empty update requests.

      if (Object.keys(data).length === 0) {
        ctx.addIssue({
          code: "custom",

          message:
            "At least one flyer content field is required.",
        });
      }

      const pageCount = data.pageSettings?.pageCount;

      // Validate page count when supplied.

      if (
        pageCount !== undefined &&
        pageCount % 2 !== 0
      ) {
        ctx.addIssue({
          code: "custom",

          path: ["pageSettings", "pageCount"],

          message: "Flyer page count must be even.",
        });
      }

      // Validate sections when page settings and
      // sections are supplied together.

      if (
        pageCount !== undefined &&
        data.sections
      ) {
        data.sections.forEach((section, index) => {
          if (section.pageNumber > pageCount) {
            ctx.addIssue({
              code: "custom",

              path: [
                "sections",
                index,
                "pageNumber",
              ],

              message:
                "Section page number exceeds the selected page count.",
            });
          }
        });
      }

      // Validate content-fit information when supplied.

      if (data.contentFit) {
        const contentFit = data.contentFit;

        if (
          pageCount !== undefined &&
          contentFit.requestedPageCount !== pageCount
        ) {
          ctx.addIssue({
            code: "custom",

            path: [
              "contentFit",
              "requestedPageCount",
            ],

            message:
              "Content-fit page count must match the selected page count.",
          });
        }

        if (
          contentFit.overflowDetected !==
          (contentFit.omittedContent.length > 0)
        ) {
          ctx.addIssue({
            code: "custom",

            path: [
              "contentFit",
              "overflowDetected",
            ],

            message:
              "Overflow status must match the omitted content list.",
          });
        }

        const effectivePageCount =
          pageCount ?? contentFit.requestedPageCount;

        if (
          contentFit.suggestedAdditionalPages !== null &&
          contentFit.suggestedAdditionalPages <=
            effectivePageCount
        ) {
          ctx.addIssue({
            code: "custom",

            path: [
              "contentFit",
              "suggestedAdditionalPages",
            ],

            message:
              "Suggested page count must be greater than the selected page count.",
          });
        }
      }
    });

// ======================================================
// 3. TYPE EXPORT
// ======================================================

export type UpdateFlyerDraftInput = z.infer<
  typeof updateFlyerDraftSchema
>;