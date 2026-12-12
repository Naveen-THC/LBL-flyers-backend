
import { AppError } from "../../../shared/errors";

import type { FlyerContent } from "../../ai-content/schemas/flyer-content.schema";
import type { DocumentAnalysis } from "../../ai-content/schemas/document-analysis.schema";

import {
  validateContentAnalysisReport,
  type ContentAnalysisIssue,
  type ContentAnalysisReport,
} from "../schemas/content-analysis.schema";

export interface AnalyzeFlyerContentInput {
  projectId: string;
  draftId: string;
  flyerContent: FlyerContent;
  documentAnalysis: DocumentAnalysis;
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function analyzeFlyerContent(
  input: AnalyzeFlyerContentInput,
): ContentAnalysisReport {
  if (!input.projectId?.trim() || !input.draftId?.trim()) {
    throw new AppError(
      "Project ID and draft ID are required.",
      400,
    );
  }

  if (!input.flyerContent || !input.documentAnalysis) {
    throw new AppError(
      "Flyer content and document analysis are required.",
      400,
    );
  }

  const issues: ContentAnalysisIssue[] = [];

  // Check for repeated section content.
  const seenContent = new Map<string, string>();

  for (const section of input.flyerContent.sections) {
    const normalizedContent = normalizeText(section.content);

    const previousHeading = seenContent.get(normalizedContent);

    if (previousHeading) {
      issues.push({
        code: "DUPLICATE_CONTENT",
        severity: "warning",
        message: `Content in "${section.heading}" appears to repeat "${previousHeading}".`,
        affectedSection: section.heading,
        recommendation:
          "Review both sections and remove unnecessary repetition.",
      });
    } else {
      seenContent.set(normalizedContent, section.heading);
    }
  }

  // Check whether safety information is present.
  const hasSafetyInformation =
    input.flyerContent.sections.some(
      (section) =>
        section.sectionType === "safety_information",
    );

  if (!hasSafetyInformation) {
    issues.push({
      code: "MISSING_SAFETY_INFORMATION",
      severity: "critical",
      message:
        "No dedicated safety information section was found.",
      affectedSection: null,
      recommendation:
        "Review the source documents and include applicable safety information before approval.",
    });
  }

  // Report unresolved source conflicts.
  for (const conflict of input.documentAnalysis.conflicts) {
    issues.push({
      code: "SOURCE_CONFLICT",
      severity: "critical",
      message:
        `Conflicting source information was found for "${conflict.field}".`,
      affectedSection: null,
      recommendation:
        "Ask an authorized reviewer to resolve the conflict using the original source documents.",
    });
  }

  // Report uncertain source information.
  for (const uncertain of input.documentAnalysis.uncertainInformation) {
    issues.push({
      code: "UNCERTAIN_SOURCE_INFORMATION",
      severity: "warning",
      message: uncertain.description,
      affectedSection: null,
      recommendation:
        "Verify this information against the original source document before using it.",
    });
  }

  // Report information identified as missing during document analysis.
  for (const missing of input.documentAnalysis.missingInformation) {
    issues.push({
      code: "MISSING_SOURCE_INFORMATION",
      severity: "warning",
      message: `Source analysis identified missing information: ${missing}`,
      affectedSection: null,
      recommendation:
        "Check whether this information is required and obtain an approved source before adding it.",
    });
  }

  const report = {
    projectId: input.projectId,
    draftId: input.draftId,
    status: issues.length > 0 ? "needs_review" as const : "passed" as const,
    reviewRequired: true as const,
    totalIssues: issues.length,
    issues,
    analyzedAt: new Date().toISOString(),
  };

  return validateContentAnalysisReport(report);
}
