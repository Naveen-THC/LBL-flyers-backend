import { z } from "zod";

import {
  flyerDesignPlanSchema,
} from "./flyer-design-plan.schema";

import {
  designValidationReportSchema,
} from "./design-validation.schema";

// ======================================================
// 1. COMMON SCHEMAS
// ======================================================

const identifierSchema = z
  .string()
  .trim()
  .min(1)
  .max(200);

const timestampSchema = z.iso.datetime({
  offset: true,
});

const fingerprintSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/);

const similarityScoreSchema = z
  .number()
  .min(0)
  .max(100);

const nullableTokenSchema = z
  .number()
  .int()
  .nonnegative()
  .nullable();

// ======================================================
// 2. GENERATION MODE
// ======================================================

export const designGenerationModeSchema = z.enum([
  "generate",
  "regenerate",
]);

// ======================================================
// 3. TOKEN USAGE
// ======================================================

export const creativeDesignTokenUsageSchema = z.object({
  inputTokens: nullableTokenSchema,

  outputTokens: nullableTokenSchema,

  cachedInputTokens: nullableTokenSchema,

  totalTokens: nullableTokenSchema,
});

// ======================================================
// 4. GENERATION METADATA
// ======================================================

export const creativeDesignGenerationMetadataSchema =
  z.object({
    providerId: identifierSchema,

    providerVersion: identifierSchema,

    model: identifierSchema.nullable(),

    promptVersion: identifierSchema,

    generationId: identifierSchema,

    variationSeed: identifierSchema,

    planningMethod: z.enum([
      "rule_based",
      "ai_assisted",
    ]),

    startedAt: timestampSchema,

    completedAt: timestampSchema,

    durationMs: z.number().int().nonnegative(),

    usage: creativeDesignTokenUsageSchema.nullable(),
  })
  .superRefine((metadata, ctx) => {
    if (
      Date.parse(metadata.completedAt) <
      Date.parse(metadata.startedAt)
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["completedAt"],

        message:
          "Generation completion time cannot precede its start time.",
      });
    }
  });

// ======================================================
// 5. SIMILARITY COMPONENTS
// ======================================================

export const designSimilarityComponentsSchema =
  z.object({
    layout: similarityScoreSchema,

    colorPalette: similarityScoreSchema,

    typography: similarityScoreSchema,

    background: similarityScoreSchema,

    imagePlacement: similarityScoreSchema,

    decoration: similarityScoreSchema,
  });

// ======================================================
// 6. PAGE SIMILARITY
// ======================================================

export const pageDesignSimilaritySchema = z.object({
  pageNumber: z.number().int().min(1).max(20),

  layoutSimilarity: similarityScoreSchema,

  imagePlacementSimilarity:
    similarityScoreSchema.nullable(),

  backgroundSimilarity: similarityScoreSchema,

  decorationSimilarity: similarityScoreSchema,
});

// ======================================================
// 7. COMPLETE SIMILARITY REPORT
// ======================================================

export const designSimilarityReportSchema = z.object({
  previousGenerationId: identifierSchema,

  currentGenerationId: identifierSchema,

  overallSimilarity: similarityScoreSchema,

  similarityLevel: z.enum([
    "distinct",
    "moderately_similar",
    "highly_similar",
    "identical",
  ]),

  components: designSimilarityComponentsSchema,

  pages: z
    .array(pageDesignSimilaritySchema)
    .min(2)
    .max(20),

  meaningfulVariation: z.boolean(),

  recommendations: z.array(z.string().min(1)),

  comparedAt: timestampSchema,
});

// ======================================================
// 8. SAVED DESIGN RECORD
// ======================================================

export const savedFlyerDesignSchema = z
  .object({
    schemaVersion: z.literal(1),

    designId: identifierSchema,

    projectId: identifierSchema,

    draftId: identifierSchema,

    generationId: identifierSchema,

    versionNumber: z.number().int().positive(),

    mode: designGenerationModeSchema,

    previousDesignId: identifierSchema.nullable(),

    sourceDraftUpdatedAt: timestampSchema,

    sourceFingerprint: fingerprintSchema,

    visualFingerprint: fingerprintSchema,

    designPlan: flyerDesignPlanSchema,

    metadata: creativeDesignGenerationMetadataSchema,

    validation: designValidationReportSchema,

    similarity: designSimilarityReportSchema.nullable(),

    status: z.literal("draft"),

    reviewRequired: z.literal(true),

    createdAt: timestampSchema,
  })
  .superRefine((record, ctx) => {
    const plan = record.designPlan;

    const metadata = record.metadata;

    const validation = record.validation;

    // --------------------------------------------------
    // A. Project and draft consistency
    // --------------------------------------------------

    if (record.projectId !== plan.projectId) {
      ctx.addIssue({
        code: "custom",

        path: ["projectId"],

        message: "Design project ID mismatch.",
      });
    }

    if (record.draftId !== plan.draftId) {
      ctx.addIssue({
        code: "custom",

        path: ["draftId"],

        message: "Design draft ID mismatch.",
      });
    }

    // --------------------------------------------------
    // B. Generation consistency
    // --------------------------------------------------

    if (
      record.generationId !== plan.generationId ||
      record.generationId !== metadata.generationId
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["generationId"],

        message: "Generation ID mismatch.",
      });
    }

    if (
      plan.variationSeed !== metadata.variationSeed ||
      plan.planningMethod !== metadata.planningMethod
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["metadata"],

        message:
          "Generation metadata does not match the design plan.",
      });
    }

    // --------------------------------------------------
    // C. Source consistency
    // --------------------------------------------------

    if (
      record.sourceFingerprint !==
        plan.sourceFingerprint ||
      record.sourceDraftUpdatedAt !==
        plan.sourceDraftUpdatedAt
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["sourceFingerprint"],

        message: "Design source information mismatch.",
      });
    }

    // --------------------------------------------------
    // D. Validation report consistency
    // --------------------------------------------------

    if (
      validation.projectId !== record.projectId ||
      validation.draftId !== record.draftId ||
      validation.generationId !== record.generationId
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["validation"],

        message:
          "Validation report does not belong to this design.",
      });
    }

    if (
      !validation.schemaValid ||
      !validation.canProceedToRendering ||
      validation.status === "failed"
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["validation"],

        message:
          "Only successfully validated designs can be saved.",
      });
    }

    // --------------------------------------------------
    // E. Generation mode consistency
    // --------------------------------------------------

    if (
      record.mode === "generate" &&
      (
        record.previousDesignId !== null ||
        record.similarity !== null
      )
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["mode"],

        message:
          "First-time generation cannot reference a previous design.",
      });
    }

    if (
      record.mode === "regenerate" &&
      (
        record.previousDesignId === null ||
        record.similarity === null
      )
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["mode"],

        message:
          "Regeneration requires a previous design and similarity report.",
      });
    }

    // --------------------------------------------------
    // F. Similarity consistency
    // --------------------------------------------------

    if (record.similarity) {
      if (
        record.similarity.currentGenerationId !==
        record.generationId
      ) {
        ctx.addIssue({
          code: "custom",

          path: ["similarity"],

          message:
            "Similarity report generation ID mismatch.",
        });
      }

      if (
        record.similarity.previousGenerationId ===
        record.generationId
      ) {
        ctx.addIssue({
          code: "custom",

          path: ["similarity"],

          message:
            "A design cannot be regenerated from itself.",
        });
      }
    }

    if (record.previousDesignId === record.designId) {
      ctx.addIssue({
        code: "custom",

        path: ["previousDesignId"],

        message:
          "A design cannot reference itself.",
      });
    }
  });

// ======================================================
// 9. DESIGN HISTORY STATE
// ======================================================

export const flyerDesignHistoryStateSchema = z.object({
  projectId: identifierSchema,

  draftId: identifierSchema,

  totalDesigns: z.number().int().nonnegative(),

  latestVersionNumber: z.number().int().nonnegative(),

  latestDesignId: identifierSchema.nullable(),

  activeDesignId: identifierSchema.nullable(),

  createdAt: timestampSchema,

  updatedAt: timestampSchema,
});

// ======================================================
// 10. EXPORTED TYPES
// ======================================================

export type SavedFlyerDesign = z.infer<
  typeof savedFlyerDesignSchema
>;

export type FlyerDesignHistoryState = z.infer<
  typeof flyerDesignHistoryStateSchema
>;

// ======================================================
// 11. VALIDATORS
// ======================================================

export function validateSavedFlyerDesign(
  data: unknown,
): SavedFlyerDesign {
  return savedFlyerDesignSchema.parse(data);
}

export function validateFlyerDesignHistoryState(
  data: unknown,
): FlyerDesignHistoryState {
  return flyerDesignHistoryStateSchema.parse(data);
}