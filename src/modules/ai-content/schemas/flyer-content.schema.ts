import { z } from "zod";

// ======================================================
// 1. COMMON SCHEMAS
// ======================================================

const requiredTextSchema = z.string().trim().min(1);

const sourceReferenceSchema = z.object({
  sourceType: z.enum([
    "project_information",
    "reference_document",
  ]),

  sourceDocument: requiredTextSchema.nullable(),

  pageNumber: z.number().int().positive().nullable(),

  supportingText: requiredTextSchema,
});

// ======================================================
// 2. FLYER SECTION SCHEMA
// ======================================================

export const flyerSectionSchema = z.object({
  sectionType: z.enum([
    "product_overview",
    "composition",
    "indications",
    "dosage",
    "safety_information",
    "storage",
    "other",
  ]),

  heading: requiredTextSchema,

  content: requiredTextSchema,

  pageNumber: z.number().int().min(1).max(20),

  sourceReferences: z.array(sourceReferenceSchema).min(1),
});

// ======================================================
// 3. OMITTED CONTENT SCHEMA
// ======================================================

export const omittedContentSchema = z.object({
  heading: requiredTextSchema,

  reason: requiredTextSchema,

  sourceReferences: z.array(sourceReferenceSchema).min(1),
});

// ======================================================
// 4. CONTENT FIT SCHEMA
// ======================================================

export const contentFitSchema = z.object({
  requestedPageCount: z.number().int().min(2).max(20),

  suggestedAdditionalPages: z
    .number()
    .int()
    .min(2)
    .max(20)
    .nullable(),

  overflowDetected: z.boolean(),

  omittedContent: z.array(omittedContentSchema),

  compressionApplied: z.boolean(),
});

// ======================================================
// 5. FLYER CONTENT BASE SCHEMA
// ======================================================

// This schema contains only the object structure.
// Other schemas can safely use omit(), pick(), and partial().

export const flyerContentBaseSchema = z.object({
  productName: requiredTextSchema,

  headline: requiredTextSchema,

  subheadline: requiredTextSchema,

  pageSettings: z.object({
    pageCount: z.number().int().min(2).max(20),

    pageFormat: z.enum([
      "large_format",
      "presentation_folder",
      "a4",
      "us_letter",
      "a5",
      "half_page",
      "quarter_page",
      "postcard",
      "dl",
      "rackcard",
    ]),

    orientation: z.enum([
      "portrait",
      "landscape",
    ]),
  }),

  sections: z.array(flyerSectionSchema).min(1),

  contentFit: contentFitSchema,

  disclaimer: requiredTextSchema,

  reviewRequired: z.literal(true),

  status: z.literal("draft"),
});

// ======================================================
// 6. COMPLETE FLYER CONTENT VALIDATION
// ======================================================

export const flyerContentSchema =
  flyerContentBaseSchema.superRefine((data, ctx) => {
    const pageCount = data.pageSettings.pageCount;

    // Validate even page count.

    if (pageCount % 2 !== 0) {
      ctx.addIssue({
        code: "custom",

        path: ["pageSettings", "pageCount"],

        message: "Flyer page count must be even.",
      });
    }

    // Validate content-fit page count.

    if (
      data.contentFit.requestedPageCount !== pageCount
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["contentFit", "requestedPageCount"],

        message:
          "Content-fit page count must match the selected page count.",
      });
    }

    // Validate section page assignments.

    data.sections.forEach((section, index) => {
      if (section.pageNumber > pageCount) {
        ctx.addIssue({
          code: "custom",

          path: ["sections", index, "pageNumber"],

          message:
            "Section page number exceeds the selected page count.",
        });
      }
    });

    // Validate overflow consistency.

    if (
      data.contentFit.overflowDetected !==
      (data.contentFit.omittedContent.length > 0)
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["contentFit", "overflowDetected"],

        message:
          "Overflow status must match the omitted content list.",
      });
    }

    // Validate suggested additional pages.

    if (
      data.contentFit.suggestedAdditionalPages !== null &&
      data.contentFit.suggestedAdditionalPages <= pageCount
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
  });

// ======================================================
// 7. TYPE EXPORTS
// ======================================================

export type FlyerContent = z.infer<
  typeof flyerContentSchema
>;

export type FlyerSection = z.infer<
  typeof flyerSectionSchema
>;

export type OmittedContent = z.infer<
  typeof omittedContentSchema
>;

export type ContentFit = z.infer<
  typeof contentFitSchema
>;

// ======================================================
// 8. VALIDATION FUNCTIONS
// ======================================================

export function validateFlyerContent(
  data: unknown,
): FlyerContent {
  return flyerContentSchema.parse(data);
}

export function validateFlyerSection(
  data: unknown,
): FlyerSection {
  return flyerSectionSchema.parse(data);
}