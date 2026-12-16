import { z } from "zod";

// ======================================================
// 1. VALIDATION ISSUE CODES
// ======================================================

export const designValidationIssueCodeSchema = z.enum([
  "INVALID_DESIGN_SCHEMA",
  "INVALID_SOURCE_CONTEXT",
  "PROJECT_MISMATCH",
  "DRAFT_MISMATCH",
  "STALE_SOURCE_DRAFT",
  "SOURCE_FINGERPRINT_MISMATCH",
  "PAGE_SETTINGS_MISMATCH",
  "INVALID_PAGE_DIMENSIONS",
  "INVALID_SECTION_REFERENCE",
  "MISSING_SECTION",
  "DUPLICATE_SECTION",
  "INCORRECT_SECTION_PAGE",
  "MISSING_PRODUCT_NAME",
  "MISSING_HEADLINE",
  "MISSING_SUBHEADLINE",
  "MISSING_DISCLAIMER",
  "INVALID_ASSET_REFERENCE",
  "MISSING_ASSIGNED_ASSET",
  "DUPLICATE_ASSET",
  "INCORRECT_ASSET_PAGE",
  "UNASSIGNED_ASSET_USED",
  "UNASSIGNED_ASSET",
  "ELEMENT_OUTSIDE_PAGE",
  "ELEMENT_OVERLAP",
  "POTENTIAL_DECORATIVE_OBSTRUCTION",
  "UNSUPPORTED_FONT",
  "LOW_TEXT_CONTRAST",
  "COMPLEX_BACKGROUND_CONTRAST",
  "CONTENT_OVERFLOW",
  "CONTENT_OVERFLOW_RISK",
  "SOURCE_CONTENT_OMITTED",
  "INSUFFICIENT_IMAGE_SPACE",
  "EMPTY_PAGE",
  "PROVIDER_REPORTED_ERROR",
  "PROVIDER_REPORTED_WARNING",
]);

// ======================================================
// 2. VALIDATION CATEGORY
// ======================================================

export const designValidationCategorySchema = z.enum([
  "schema",
  "source",
  "content",
  "assets",
  "geometry",
  "typography",
  "readability",
  "overflow",
  "provider",
]);

// ======================================================
// 3. VALIDATION SEVERITY
// ======================================================

export const designValidationSeveritySchema = z.enum([
  "error",
  "warning",
  "info",
]);

// ======================================================
// 4. INDIVIDUAL VALIDATION ISSUE
// ======================================================

export const designValidationIssueSchema = z.object({
  code: designValidationIssueCodeSchema,

  category: designValidationCategorySchema,

  severity: designValidationSeveritySchema,

  pageNumber: z
    .number()
    .int()
    .min(1)
    .max(20)
    .nullable(),

  blockId: z.string().nullable(),

  message: z.string().min(1),

  recommendation: z.string().min(1),
});

// ======================================================
// 5. VALIDATION SUMMARY
// ======================================================

export const designValidationSummarySchema = z.object({
  totalPages: z.number().int().nonnegative(),

  totalBlocks: z.number().int().nonnegative(),

  expectedSections: z.number().int().nonnegative(),

  referencedSections: z.number().int().nonnegative(),

  expectedAssignedAssets: z.number().int().nonnegative(),

  referencedAssets: z.number().int().nonnegative(),

  errorCount: z.number().int().nonnegative(),

  warningCount: z.number().int().nonnegative(),

  infoCount: z.number().int().nonnegative(),
});

// ======================================================
// 6. VALIDATION REPORT
// ======================================================

export const designValidationReportSchema = z
  .object({
    projectId: z.string().min(1),

    draftId: z.string().min(1),

    generationId: z.string().nullable(),

    status: z.enum([
      "passed",
      "passed_with_warnings",
      "failed",
    ]),

    schemaValid: z.boolean(),

    canProceedToRendering: z.boolean(),

    rendererValidationRequired: z.literal(true),

    reviewRequired: z.literal(true),

    issues: z.array(designValidationIssueSchema),

    summary: designValidationSummarySchema,

    validatedAt: z.iso.datetime({
      offset: true,
    }),
  })
  .superRefine((report, ctx) => {
    const errors = report.issues.filter(
      (issue) => issue.severity === "error",
    ).length;

    const warnings = report.issues.filter(
      (issue) => issue.severity === "warning",
    ).length;

    const infos = report.issues.filter(
      (issue) => issue.severity === "info",
    ).length;

    if (
      report.summary.errorCount !== errors ||
      report.summary.warningCount !== warnings ||
      report.summary.infoCount !== infos
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["summary"],

        message:
          "Validation summary does not match reported issues.",
      });
    }

    const expectedStatus =
      errors > 0 || !report.schemaValid
        ? "failed"
        : warnings > 0
          ? "passed_with_warnings"
          : "passed";

    if (report.status !== expectedStatus) {
      ctx.addIssue({
        code: "custom",

        path: ["status"],

        message:
          "Validation status does not match validation results.",
      });
    }

    const expectedEligibility =
      report.schemaValid && errors === 0;

    if (
      report.canProceedToRendering !==
      expectedEligibility
    ) {
      ctx.addIssue({
        code: "custom",

        path: ["canProceedToRendering"],

        message:
          "Rendering eligibility is inconsistent with validation results.",
      });
    }
  });

// ======================================================
// 7. EXPORTED TYPES
// ======================================================

export type DesignValidationIssueCode = z.infer<
  typeof designValidationIssueCodeSchema
>;

export type DesignValidationCategory = z.infer<
  typeof designValidationCategorySchema
>;

export type DesignValidationSeverity = z.infer<
  typeof designValidationSeveritySchema
>;

export type DesignValidationIssue = z.infer<
  typeof designValidationIssueSchema
>;

export type DesignValidationSummary = z.infer<
  typeof designValidationSummarySchema
>;

export type DesignValidationReport = z.infer<
  typeof designValidationReportSchema
>;

// ======================================================
// 8. REPORT VALIDATOR
// ======================================================

export function validateDesignValidationReport(
  data: unknown,
): DesignValidationReport {
  return designValidationReportSchema.parse(data);
}