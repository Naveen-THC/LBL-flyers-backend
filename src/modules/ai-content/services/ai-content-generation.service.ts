
import { AppError } from "../../../shared/errors";

import {
  generateLblFlyerContent,
  type FlyerGenerationPipelineResult,
} from "./pipeline/flyer-generation-pipeline.service";

import {
  saveGeneratedFlyerDraft,
  getProjectFlyerDraft,
  editProjectFlyerDraft,
} from "./generated-flyer-draft.service";

import type {
  AnalyzeDocumentsFunction,
} from "./pipeline/document-processing.service";

import type {
  GenerateFlyerContentResponse,
} from "./generation/flyer-content.service";

import type {
  GeneratedFlyerDraftRecord,
} from "../repositories/generated-flyer-draft.repository";

import {
  getLblRecord,
} from "../../lbl/repositories/lbl.repository";

import {
  regenerateFlyerSection,
} from "./generation/flyer-section.service";

import type {
  RegenerateFlyerSectionBody,
} from "../schemas/regenerate-flyer-section.schema";

export interface AIContentProvider {
  analyzeDocuments: AnalyzeDocumentsFunction;
  generateResponse: GenerateFlyerContentResponse;
}

let activeProvider: AIContentProvider | null = null;

export function configureAIContentProvider(
  provider: AIContentProvider,
): void {
  if (
    typeof provider.analyzeDocuments !== "function" ||
    typeof provider.generateResponse !== "function"
  ) {
    throw new Error("A valid AI content provider is required.");
  }

  activeProvider = provider;
}

export type SavedFlyerGenerationResult =
  FlyerGenerationPipelineResult & {
    draft: GeneratedFlyerDraftRecord;
  };

export async function generateFlyerForProject(
  projectId: string,
): Promise<SavedFlyerGenerationResult> {
  if (!projectId?.trim()) {
    throw new AppError("Project ID is required.", 400);
  }

  const provider = activeProvider;

  if (!provider) {
    throw new AppError(
      "AI content generation is currently unavailable. An approved AI provider has not been configured.",
      503,
    );
  }

  // Safely execute document analysis.
  const safeAnalyzeDocuments: AnalyzeDocumentsFunction = async (
    ...args
  ) => {
    try {
      return await provider.analyzeDocuments(...args);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError(
        "Document analysis provider request failed.",
        502,
      );
    }
  };

  // Safely execute content generation.
  const safeGenerateResponse: GenerateFlyerContentResponse = async (
    ...args
  ) => {
    try {
      return await provider.generateResponse(...args);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }

      throw new AppError(
        "AI content generation provider request failed.",
        502,
      );
    }
  };

  const result = await generateLblFlyerContent({
    projectId,
    analyzeDocuments: safeAnalyzeDocuments,
    generateResponse: safeGenerateResponse,
  });

  const draft = await saveGeneratedFlyerDraft({
    projectId,
    flyerContent: result.flyerContent,
    analysis: result.analysis,
    documents: result.documents,
  });

  return {
    ...result,
    draft,
  };
}

export async function regenerateSavedFlyerSection(
  projectId: string,
  draftId: string,
  sectionIndex: number,
  input: RegenerateFlyerSectionBody,
) {
  if (!projectId?.trim() || !draftId?.trim()) {
    throw new AppError(
      "Project ID and draft ID are required.",
      400,
    );
  }

  if (!Number.isInteger(sectionIndex) || sectionIndex < 0) {
    throw new AppError("Invalid section index.", 400);
  }

  const provider = activeProvider;

  if (!provider) {
    throw new AppError(
      "AI content generation is currently unavailable. An approved AI provider has not been configured.",
      503,
    );
  }

  const project = await getLblRecord(projectId);

  if (!project) {
    throw new AppError("LBL project not found.", 404);
  }

  const existingDraft = await getProjectFlyerDraft(
    projectId,
    draftId,
  );

  if (
    !existingDraft.flyerContent ||
    !Array.isArray(existingDraft.flyerContent.sections)
  ) {
    throw new AppError(
      "The saved flyer draft has an invalid content structure.",
      409,
    );
  }

  const currentSection =
    existingDraft.flyerContent.sections[sectionIndex];

  if (!currentSection) {
    throw new AppError("Flyer section not found.", 404);
  }

  const pageSettings = project.pageSettings;

  if (!pageSettings) {
    throw new AppError(
      "Project page settings are missing. Please update the LBL project.",
      409,
    );
  }

  // Ensure the saved draft and current project use the same page settings.
  const draftPageSettings = existingDraft.flyerContent.pageSettings;

  if (
    !draftPageSettings ||
    draftPageSettings.pageCount !== pageSettings.pageCount ||
    draftPageSettings.pageFormat !== pageSettings.pageFormat ||
    draftPageSettings.orientation !== pageSettings.orientation
  ) {
    throw new AppError(
      "The saved draft uses different page settings from the current project. Regenerate the flyer content before regenerating individual sections.",
      409,
    );
  }

  const projectInformation: Record<string, unknown> = {
    productName: project.productName,
    companyName: project.companyName,
    therapeuticArea: project.therapeuticArea,
    targetAudience: project.targetAudience,
    productDescription: project.productDescription,
    pageSettings,
  };

  const regeneratedSection = await regenerateFlyerSection(
    {
      projectInformation,
      analysis: existingDraft.analysis,
      currentSection,
      instruction: input.instruction,
    },
    provider.generateResponse,
  );

  const updatedSections = [
    ...existingDraft.flyerContent.sections,
  ];

  updatedSections[sectionIndex] = regeneratedSection;

  // The draft service validates the complete flyer content
  // and creates a version snapshot before saving the update.
  return editProjectFlyerDraft(
    projectId,
    draftId,
    {
      sections: updatedSections,
    },
  );
}
