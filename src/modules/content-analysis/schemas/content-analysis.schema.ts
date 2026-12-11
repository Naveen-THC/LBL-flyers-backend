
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
  affectedSection: z.string().nullable(),
  recommendation: z.string().trim().min(1),
});

export const contentAnalysisReportSchema = z.object({
  projectId: z.string().min(1),
  draftId: z.string().min(1),
  status: z.enum(["passed", "needs_review"]),
  reviewRequired: z.literal(true),
  totalIssues: z.number().int().min(0),
  issues: z.array(contentAnalysisIssueSchema),
  analyzedAt: z.string().datetime(),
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
