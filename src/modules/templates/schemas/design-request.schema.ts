import { z } from "zod";

import {
  designColorSchema,
  designFontFamilySchema,
} from "./design-system.schema";

// ======================================================
// 1. COMMON IDENTIFIER
// ======================================================

const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine(
    (value) =>
      !value.includes("/") &&
      value !== "." &&
      value !== ".." &&
      !/^__.*__$/.test(value),
    {
      message: "Invalid document identifier.",
    },
  );

// ======================================================
// 2. PROJECT AND DRAFT PARAMETERS
// ======================================================

export const flyerDesignParamsSchema = z.object({
  projectId: identifierSchema,

  draftId: identifierSchema,
});

// ======================================================
// 3. SPECIFIC DESIGN PARAMETERS
// ======================================================

export const flyerDesignIdParamsSchema =
  flyerDesignParamsSchema.extend({
    designId: identifierSchema,
  });

// ======================================================
// 4. DESIGN PREFERENCES
// ======================================================

export const flyerDesignPreferencesSchema = z
  .object({
    creativeInstructions: z
      .string()
      .trim()
      .max(3000)
      .optional(),

    preferredColors: z
      .array(designColorSchema)
      .max(10)
      .optional(),

    preferredFonts: z
      .array(designFontFamilySchema)
      .max(5)
      .optional(),

    targetAudience: z
      .string()
      .trim()
      .max(500)
      .optional(),

    brandGuidelines: z
      .string()
      .trim()
      .max(3000)
      .optional(),
  })
  .strict();

// ======================================================
// 5. GENERATE DESIGN REQUEST
// ======================================================

export const generateFlyerDesignBodySchema = z
  .object({
    preferences:
      flyerDesignPreferencesSchema.optional(),
  })
  .strict();

// ======================================================
// 6. REGENERATE DESIGN REQUEST
// ======================================================

export const regenerateFlyerDesignBodySchema =
  generateFlyerDesignBodySchema;

// ======================================================
// 7. DESIGN HISTORY PAGINATION
// ======================================================

export const listFlyerDesignsQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(50)
      .default(20),

    beforeVersion: z.coerce
      .number()
      .int()
      .positive()
      .optional(),
  })
  .strict();

// ======================================================
// 8. EXPORTED TYPES
// ======================================================

export type FlyerDesignParams = z.infer<
  typeof flyerDesignParamsSchema
>;

export type FlyerDesignIdParams = z.infer<
  typeof flyerDesignIdParamsSchema
>;

export type GenerateFlyerDesignBody = z.infer<
  typeof generateFlyerDesignBodySchema
>;

export type RegenerateFlyerDesignBody = z.infer<
  typeof regenerateFlyerDesignBodySchema
>;

export type ListFlyerDesignsQuery = z.infer<
  typeof listFlyerDesignsQuerySchema
>;