
import { AppError } from "../../../../shared/errors";

import {
  FLYER_SECTION_REGENERATION_SYSTEM_PROMPT,
} from "../../prompts";

import {
  validateFlyerSection,
  type FlyerSection,
} from "../../schemas/flyer-content.schema";

import type {
  DocumentAnalysis,
} from "../../schemas/document-analysis.schema";

import type {
  GenerateFlyerContentResponse,
} from "./flyer-content.service";

export interface FlyerSectionRegenerationInput {
  projectInformation: Record<string, unknown>;
  analysis: DocumentAnalysis;
  currentSection: FlyerSection;
  instruction?: string;
}

export async function regenerateFlyerSection(
  input: FlyerSectionRegenerationInput,
  generateResponse: GenerateFlyerContentResponse,
): Promise<FlyerSection> {
  if (
    !input.projectInformation ||
    typeof input.projectInformation !== "object" ||
    Array.isArray(input.projectInformation)
  ) {
    throw new AppError("Valid project information is required.", 400);
  }

  if (!input.analysis) {
    throw new AppError("Document analysis is required.", 400);
  }

  if (input.analysis.reviewRequired !== true) {
    throw new AppError(
      "Document analysis must require human review.",
      400,
    );
  }

  if (!input.currentSection) {
    throw new AppError("A flyer section is required.", 400);
  }

  // Validate the original section before sending it to the provider.
  let currentSection: FlyerSection;

  try {
    currentSection = validateFlyerSection(input.currentSection);
  } catch {
    throw new AppError(
      "The existing section is incompatible with the current page-aware content structure. Please regenerate the flyer content.",
      409,
    );
  }

  const projectPageSettings = input.projectInformation.pageSettings as
    | { pageCount?: number }
    | undefined;

  if (
    !projectPageSettings ||
    !Number.isInteger(projectPageSettings.pageCount) ||
    projectPageSettings.pageCount! < 2
  ) {
    throw new AppError(
      "Valid project page settings are required for section regeneration.",
      400,
    );
  }

  if (currentSection.pageNumber > projectPageSettings.pageCount!) {
    throw new AppError(
      "The existing section page number exceeds the project's selected page count.",
      409,
    );
  }

  const messages = [
    {
      role: "system" as const,
      content: FLYER_SECTION_REGENERATION_SYSTEM_PROMPT,
    },
    {
      role: "user" as const,
      content: JSON.stringify({
        projectInformation: input.projectInformation,
        documentAnalysis: input.analysis,
        currentSection,
        instruction: input.instruction?.trim() || null,
        rules: {
          preserveSectionType: true,
          preservePageNumber: true,
          selectedPageCount: projectPageSettings.pageCount,
        },
      }),
    },
  ];

  let response: string | null;

  try {
    response = await generateResponse(messages);
  } catch {
    throw new AppError(
      "AI provider failed to regenerate the flyer section.",
      502,
    );
  }

  if (!response?.trim()) {
    throw new AppError(
      "AI provider returned an empty section response.",
      502,
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(response);
  } catch {
    throw new AppError(
      "AI provider returned invalid JSON for the flyer section.",
      502,
    );
  }

  let regeneratedSection: FlyerSection;

  try {
    regeneratedSection = validateFlyerSection(parsedResponse);
  } catch {
    throw new AppError(
      "AI provider returned an invalid flyer section structure.",
      502,
    );
  }

  if (regeneratedSection.sectionType !== currentSection.sectionType) {
    throw new AppError(
      "Regenerated section type must match the original section type.",
      502,
    );
  }

  if (regeneratedSection.pageNumber !== currentSection.pageNumber) {
    throw new AppError(
      "Regenerated section must remain on its original page.",
      502,
    );
  }

  if (
    regeneratedSection.pageNumber > projectPageSettings.pageCount!
  ) {
    throw new AppError(
      "Regenerated section page number exceeds the selected page count.",
      502,
    );
  }

  return regeneratedSection;
}
