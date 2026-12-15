import { z } from "zod";

// ======================================================
// 1. AI OPERATION TYPES
// ======================================================

export const aiOperationSchema = z.enum([
  "document_analysis",
  "flyer_content_generation",
  "flyer_content_regeneration",
  "flyer_section_regeneration",
  "flyer_design_generation",
  "flyer_design_regeneration",
]);

// ======================================================
// 2. TOKEN USAGE SCHEMA
// ======================================================

const nullableTokenSchema = z
  .number()
  .int()
  .nonnegative()
  .nullable();

export const aiTokenUsageSchema = z.object({
  inputTokens: nullableTokenSchema,

  outputTokens: nullableTokenSchema,

  cachedInputTokens: nullableTokenSchema,

  totalTokens: nullableTokenSchema,
});

// ======================================================
// 3. AI REQUEST STATUS
// ======================================================

export const aiUsageStatusSchema = z.enum([
  "success",
  "failed",
]);

// ======================================================
// 4. AI USAGE RECORD SCHEMA
// ======================================================

export const aiUsageRecordSchema = z.object({
  usageId: z.string().trim().min(1).max(200),

  projectId: z.string().trim().min(1).nullable(),

  draftId: z.string().trim().min(1).nullable(),

  generationId: z.string().trim().min(1).nullable(),

  providerRequestId: z.string().trim().min(1).nullable(),

  operation: aiOperationSchema,

  provider: z.string().trim().min(1),

  model: z.string().trim().min(1).nullable(),

  status: aiUsageStatusSchema,

  usage: aiTokenUsageSchema.nullable(),

  errorCode: z.string().trim().min(1).nullable(),

  durationMs: z.number().int().nonnegative(),

  startedAt: z.iso.datetime({ offset: true }),

  completedAt: z.iso.datetime({ offset: true }),

  createdAt: z.iso.datetime({ offset: true }),
});

// ======================================================
// 5. TYPES
// ======================================================

export type AIOperation = z.infer<
  typeof aiOperationSchema
>;

export type AITokenUsage = z.infer<
  typeof aiTokenUsageSchema
>;

export type AIUsageStatus = z.infer<
  typeof aiUsageStatusSchema
>;

export type AIUsageRecord = z.infer<
  typeof aiUsageRecordSchema
>;

// ======================================================
// 6. VALIDATION
// ======================================================

export function validateAIUsageRecord(
  input: unknown,
): AIUsageRecord {
  return aiUsageRecordSchema.parse(input);
}