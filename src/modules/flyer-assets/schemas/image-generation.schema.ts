import { z } from "zod";

// ======================================================
// 1. IMAGE GENERATION PURPOSE
// ======================================================

export const imageGenerationPurposeSchema = z.enum([
  "background",
  "decorative_asset",
  "abstract_healthcare",
  "conceptual_illustration",
]);

// ======================================================
// 2. IMAGE GENERATION SETTINGS
// ======================================================

export const imageGenerationSizeSchema = z.enum([
  "1024x1024",
  "1024x1536",
  "1536x1024",
]);

export const imageGenerationQualitySchema = z.enum([
  "low",
  "medium",
  "high",
]);

export const imageGenerationBackgroundSchema = z.enum([
  "opaque",
  "transparent",
  "auto",
]);

// ======================================================
// 3. IMAGE GENERATION REQUEST
// ======================================================

export const generateFlyerImageSchema = z
  .object({
    purpose: imageGenerationPurposeSchema,

    pageNumber: z
      .number()
      .int()
      .min(1)
      .max(20),

    description: z
      .string()
      .trim()
      .min(5)
      .max(3000),

    visualStyle: z
      .string()
      .trim()
      .min(1)
      .max(500)
      .default("Professional healthcare editorial design"),

    preferredColors: z
      .array(
        z.string().regex(/^#[a-fA-F0-9]{6}$/),
      )
      .max(20)
      .default([]),

    size: imageGenerationSizeSchema.default(
      "1024x1024",
    ),

    quality: imageGenerationQualitySchema.default(
      "medium",
    ),

    background:
      imageGenerationBackgroundSchema.default(
        "auto",
      ),
  })
  .strict();

// ======================================================
// 4. TYPES
// ======================================================

export type ImageGenerationPurpose = z.infer<
  typeof imageGenerationPurposeSchema
>;

export type ImageGenerationSize = z.infer<
  typeof imageGenerationSizeSchema
>;

export type ImageGenerationQuality = z.infer<
  typeof imageGenerationQualitySchema
>;

export type ImageGenerationBackground = z.infer<
  typeof imageGenerationBackgroundSchema
>;

export type GenerateFlyerImageInput = z.infer<
  typeof generateFlyerImageSchema
>;

// ======================================================
// 5. VALIDATION
// ======================================================

export function validateGenerateFlyerImageInput(
  data: unknown,
): GenerateFlyerImageInput {
  return generateFlyerImageSchema.parse(data);
}