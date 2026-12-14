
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
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function getSimilarity(first: string, second: string): number {
  const firstWords = new Set(normalizeText(first).split(" ").filter(Boolean));
  const secondWords = new Set(normalizeText(second).split(" ").filter(Boolean));

  if (firstWords.size === 0 || secondWords.size === 0) {
    return 0;
  }

  const intersection = [...firstWords].filter((word) =>
    secondWords.has(word),
  ).length;

  const union = new Set([...firstWords, ...secondWords]).size;

  return intersection / union;
}

function fieldAppearsInFlyer(
  field: string,
  flyerText: string,
): boolean {
  const normalizedField = normalizeText(field);

  if (!normalizedField) {
    return false;
  }

  if (flyerText.includes(normalizedField)) {
    return true;
  }

  const fieldWords = normalizedField
    .split(" ")
    .filter((word) => word.length > 2);

  return (
    fieldWords.length > 0 &&
    fieldWords.every((word) => flyerText.includes(word))
  );
}

export function analyzeFlyerContent(
  input: AnalyzeFlyerContentInput,
): ContentAnalysisReport {
  if (!input.projectId?.trim() || !input.draftId?.trim()) {
    throw new AppError("Project ID and draft ID are required.", 400);
  }

  if (!input.flyerContent || !input.documentAnalysis) {
    throw new AppError(
      "Flyer content and document analysis are required.",
      400,
    );
  }

  const issues: ContentAnalysisIssue[] = [];
  const sections = input.flyerContent.sections;

  // Combine flyer content for source relevance checks.
  const flyerText = normalizeText(
    [
      input.flyerContent.productName,
      input.flyerContent.headline,
      input.flyerContent.subheadline,
      ...sections.map(
        (section) => `${section.heading} ${section.content}`,
      ),
    ].join(" "),
  );

  // Check for exact and highly similar repeated sections.
  const checkedSections: Array<{
    heading: string;
    content: string;
  }> = [];

  for (const section of sections) {
    const normalizedContent = normalizeText(section.content);

    const duplicate = checkedSections.find((previous) => {
      const previousContent = normalizeText(previous.content);

      return (
        normalizedContent === previousContent ||
        (
          normalizedContent.split(" ").length >= 5 &&
          previousContent.split(" ").length >= 5 &&
          getSimilarity(normalizedContent, previousContent) >= 0.85
        )
      );
    });

    if (duplicate) {
      issues.push({
        code: "DUPLICATE_CONTENT",
        severity: "warning",
        message:
          `The section "${section.heading}" contains content similar to "${duplicate.heading}".`,
        affectedSection: section.heading,
        recommendation:
          "Review both sections and remove unnecessary repetition while preserving important product information.",
      });
    }

    checkedSections.push({
      heading: section.heading,
      content: section.content,
    });
  }

  // Check whether a dedicated safety information section exists.
  const hasSafetyInformation = sections.some(
    (section) => section.sectionType === "safety_information",
  );

  if (!hasSafetyInformation) {
    issues.push({
      code: "MISSING_SAFETY_INFORMATION",
      severity: "critical",
      message: "No dedicated safety information section was found.",
      affectedSection: null,
      recommendation:
        "Review the approved product documents and include applicable safety information before approval.",
    });
  }

  // Report unresolved source conflicts only when their field
  // appears relevant to the generated flyer.
  for (const conflict of input.documentAnalysis.conflicts) {
    if (!fieldAppearsInFlyer(conflict.field, flyerText)) {
      continue;
    }

    issues.push({
      code: "SOURCE_CONFLICT",
      severity: "critical",
      message:
        `The source documents contain conflicting information for "${conflict.field}", which appears relevant to the flyer.`,
      affectedSection: null,
      recommendation:
        "Ask an authorized reviewer to resolve the conflicting source information before approving the affected content.",
    });
  }

  // Report uncertain information when its description or
  // supporting text is relevant to the flyer.
  for (const uncertain of input.documentAnalysis.uncertainInformation) {
    const description = normalizeText(uncertain.description);
    const supportingText = normalizeText(
      uncertain.supportingText ?? "",
    );

    const isRelevant =
      (description.length >= 5 && flyerText.includes(description)) ||
      (
        supportingText.length >= 10 &&
        flyerText.includes(supportingText)
      );

    if (!isRelevant) {
      continue;
    }

    issues.push({
      code: "UNCERTAIN_SOURCE_INFORMATION",
      severity: "warning",
      message: uncertain.description,
      affectedSection: null,
      recommendation:
        "Verify this information against the original source document before approving the related content.",
    });
  }

  // Report information missing from the source analysis.
  // This is a warning for human review, not proof that the
  // generated flyer contains incorrect information.
  for (const missing of input.documentAnalysis.missingInformation) {
    issues.push({
      code: "MISSING_SOURCE_INFORMATION",
      severity: "warning",
      message:
        `The source document analysis identified missing information: ${missing}`,
      affectedSection: null,
      recommendation:
        "Check whether this information is required for the flyer. Obtain an approved source before adding it.",
    });
  }

  const report = {
    projectId: input.projectId,
    draftId: input.draftId,
    status:
      issues.length > 0
        ? ("needs_review" as const)
        : ("passed" as const),
    reviewRequired: true as const,
    totalIssues: issues.length,
    issues,
    analyzedAt: new Date().toISOString(),
  };

  return validateContentAnalysisReport(report);
}
