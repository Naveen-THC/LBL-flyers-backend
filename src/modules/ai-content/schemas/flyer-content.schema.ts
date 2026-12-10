
import { z } from "zod";

// Required non-empty text.
const requiredTextSchema = z.string().trim().min(1);

// Source types for generated flyer content.
const sourceReferenceSchema = z.object({
  sourceType: z.enum([
    "project_information",
    "reference_document",
  ]),

  sourceDocument: requiredTextSchema.nullable(),

  pageNumber: z.number().int().positive().nullable(),

  supportingText: requiredTextSchema,
});

// Individual flyer content sections.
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

  sourceReferences: z.array(sourceReferenceSchema).min(1),
});

// Complete flyer content structure.
export const flyerContentSchema = z.object({
  productName: requiredTextSchema,

  headline: requiredTextSchema,

  subheadline: requiredTextSchema,

  sections: z.array(flyerSectionSchema).min(1),

  disclaimer: requiredTextSchema,

  reviewRequired: z.literal(true),

  status: z.literal("draft"),
});

// Export TypeScript type.
export type FlyerContent = z.infer<
  typeof flyerContentSchema
>;

// Validate generated flyer content.
export function validateFlyerContent(
  data: unknown,
): FlyerContent {
  return flyerContentSchema.parse(data);
}

export type FlyerSection = z.infer<typeof flyerSectionSchema>;

export function validateFlyerSection(
  data: unknown,
): FlyerSection {
  return flyerSectionSchema.parse(data);
}