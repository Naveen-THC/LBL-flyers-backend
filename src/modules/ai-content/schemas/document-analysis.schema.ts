import { z } from "zod";

// Required non-empty text.
const requiredTextSchema = z.string().trim().min(1);

const extractedFactValueSchema = z.preprocess(
  (value) => {
    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      return String(value);
    }

    return value;
  },
  requiredTextSchema,
);

// Valid extraction methods.
const extractionMethodSchema = z.enum([
  "text",
  "ocr",
  "mixed",
  "unknown",
]);

// Extracted pharmaceutical facts.
const extractedFactSchema = z.object({
  field: requiredTextSchema,
  value: extractedFactValueSchema,

  sourceDocument: requiredTextSchema,

  pageNumber: z.number().int().positive().nullable(),

  supportingText: requiredTextSchema,

  extractionMethod: extractionMethodSchema,

  confidence: z.number().min(0).max(100).nullable(),

  status: z.enum([
    "supported",
    "uncertain",
    "conflicting",
  ]),
});

// Conflicting information from different sources.
const conflictStatementSchema = z.object({
  value: requiredTextSchema,
  sourceDocument: requiredTextSchema,
  pageNumber: z.number().int().positive().nullable(),
});

const conflictSchema = z.object({
  field: requiredTextSchema,

  statements: z.array(conflictStatementSchema).min(2),

  resolutionStatus: z.literal("requires_human_review"),
});

// Uncertain or unclear information.
const uncertainInformationSchema = z.object({
  description: requiredTextSchema,
  sourceDocument: requiredTextSchema.nullable(),
  pageNumber: z.number().int().positive().nullable(),
  supportingText: z.string().trim().nullable(),
});

// Source reference information.
const sourceReferenceSchema = z.object({
  documentName: requiredTextSchema,
  pageNumber: z.number().int().positive().nullable(),
  supportingText: requiredTextSchema,
  extractionMethod: extractionMethodSchema,
  confidence: z.number().min(0).max(100).nullable(),
});

// Complete document analysis response.
export const documentAnalysisSchema = z.object({
  productInformation: z.record(
    z.string(),
    z.unknown(),
  ),

  extractedFacts: z.array(extractedFactSchema),

  missingInformation: z.array(requiredTextSchema),

  conflicts: z.array(conflictSchema),

  uncertainInformation: z.array(
    uncertainInformationSchema,
  ),

  sourceReferences: z.array(sourceReferenceSchema),

  reviewRequired: z.literal(true),
});

// TypeScript type inferred from Zod schema.
export type DocumentAnalysis = z.infer<
  typeof documentAnalysisSchema
>;

// Validate AI response.
export function validateDocumentAnalysis(
  data: unknown,
): DocumentAnalysis {
  return documentAnalysisSchema.parse(data);
}
