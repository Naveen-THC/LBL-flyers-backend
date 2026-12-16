
import { z } from "zod";

export const contentAnalysisIssueSchema = z.object({
  code: z.enum([
    "DUPLICATE_CONTENT",
    "MISSING_SAFETY_INFORMATION",
    "SOURCE_CONFLICT",
    "UNCERTAIN_SOURCE_INFORMATION",
    "MISSING_SOURCE_INFORMATION",
  ]),
  severity: z.enum(["warning", "critical"]),
  message: z.string().trim().min(1),
  affectedSection: z.string().trim().nullable(),
  recommendation: z.string().trim().min(1),
});

export const contentAnalysisReportSchema = z
  .object({
    projectId: z.string().trim().min(1),
    draftId: z.string().trim().min(1),
    status: z.enum(["passed", "needs_review"]),
    reviewRequired: z.literal(true),
    totalIssues: z.number().int().min(0),
    issues: z.array(contentAnalysisIssueSchema),
    analyzedAt: z.string().datetime(),
  })
  .superRefine((report, context) => {
    if (report.totalIssues !== report.issues.length) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["totalIssues"],
        message: "Total issues must match the number of issues in the report.",
      });
    }

    const expectedStatus =
      report.issues.length === 0 ? "passed" : "needs_review";

    if (report.status !== expectedStatus) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["status"],
        message: `Report status must be "${expectedStatus}" based on the detected issues.`,
      });
    }
  });

export type ContentAnalysisIssue = z.infer<
  typeof contentAnalysisIssueSchema
>;

export type ContentAnalysisReport = z.infer<
  typeof contentAnalysisReportSchema
>;

export function validateContentAnalysisReport(
  data: unknown,
): ContentAnalysisReport {
  return contentAnalysisReportSchema.parse(data);
}
