
import { z } from "zod";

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

  // Page on which this section should appear.
  pageNumber: z.number().int().min(1).max(20),

  sourceReferences: z.array(sourceReferenceSchema).min(1),
});

export const omittedContentSchema = z.object({
  heading: requiredTextSchema,
  reason: requiredTextSchema,

  sourceReferences: z.array(sourceReferenceSchema).min(1),
});

export const contentFitSchema = z.object({
  requestedPageCount: z.number().int().min(2).max(20),

  // AI's estimate if the requested pages are insufficient.
  suggestedAdditionalPages: z
    .number()
    .int()
    .min(2)
    .max(20)
    .nullable(),

  overflowDetected: z.boolean(),

  // The AI must identify anything it could not include.
  omittedContent: z.array(omittedContentSchema),

  // Indicates whether the AI shortened wording to fit.
  compressionApplied: z.boolean(),
});

export const flyerContentSchema = z.object({
  productName: requiredTextSchema,
  headline: requiredTextSchema,
  subheadline: requiredTextSchema,

  // Physical page requirements selected by the user.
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
    orientation: z.enum(["portrait", "landscape"]),
  }),

  // Every section must identify its target page.
  sections: z.array(flyerSectionSchema).min(1),

  contentFit: contentFitSchema,

  disclaimer: requiredTextSchema,
  reviewRequired: z.literal(true),
  status: z.literal("draft"),
}).superRefine((data, ctx) => {
  const pageCount = data.pageSettings.pageCount;

  if (pageCount % 2 !== 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["pageSettings", "pageCount"],
      message: "Flyer page count must be even.",
    });
  }

  if (data.contentFit.requestedPageCount !== pageCount) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["contentFit", "requestedPageCount"],
      message: "Content-fit page count must match the selected page count.",
    });
  }

  data.sections.forEach((section, index) => {
    if (section.pageNumber > pageCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sections", index, "pageNumber"],
        message: "Section page number exceeds the selected page count.",
      });
    }
  });

  if (
    data.contentFit.overflowDetected !==
    (data.contentFit.omittedContent.length > 0)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["contentFit", "overflowDetected"],
      message: "Overflow status must match the omitted content list.",
    });
  }

  if (
    data.contentFit.suggestedAdditionalPages !== null &&
    data.contentFit.suggestedAdditionalPages <= pageCount
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["contentFit", "suggestedAdditionalPages"],
      message: "Suggested page count must be greater than the selected page count.",
    });
  }
});

export type FlyerContent = z.infer<typeof flyerContentSchema>;
export type FlyerSection = z.infer<typeof flyerSectionSchema>;
export type OmittedContent = z.infer<typeof omittedContentSchema>;
export type ContentFit = z.infer<typeof contentFitSchema>;

export function validateFlyerContent(data: unknown): FlyerContent {
  return flyerContentSchema.parse(data);
}

export function validateFlyerSection(data: unknown): FlyerSection {
  return flyerSectionSchema.parse(data);
}
