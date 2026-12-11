
import {
  processProjectDocuments,
  type AnalyzeDocumentsFunction,
  type DocumentProcessingInput,
  type DocumentProcessingResult,
  type FlyerProjectPageSettings,
} from "./document-processing.service";

import {
  loadLblProjectDocuments,
} from "./lbl-project-document.service";

import {
  generateFlyerContent,
  type GenerateFlyerContentResponse,
} from "../generation/flyer-content.service";

import type {
  FlyerContent,
} from "../../schemas/flyer-content.schema";

export type LoadProjectDocumentsFunction = (
  projectId: string,
) => Promise<DocumentProcessingInput>;

export interface FlyerGenerationPipelineInput {
  projectId: string;
  analyzeDocuments: AnalyzeDocumentsFunction;
  generateResponse: GenerateFlyerContentResponse;
  loadProjectDocuments?: LoadProjectDocumentsFunction;
}

export interface FlyerGenerationPipelineResult
  extends DocumentProcessingResult {
  projectId: string;
  pageSettings: FlyerProjectPageSettings;
  flyerContent: FlyerContent;
}

const DEFAULT_PAGE_SETTINGS: FlyerProjectPageSettings = {
  pageCount: 2,
  pageFormat: "a4",
  orientation: "portrait",
};

export async function generateLblFlyerContent(
  input: FlyerGenerationPipelineInput,
): Promise<FlyerGenerationPipelineResult> {
  if (!input.projectId?.trim()) {
    throw new Error("Project ID is required.");
  }

  if (typeof input.analyzeDocuments !== "function") {
    throw new Error("Document analysis function is required.");
  }

  if (typeof input.generateResponse !== "function") {
    throw new Error("Flyer content generation function is required.");
  }

  const loadDocuments =
    input.loadProjectDocuments ?? loadLblProjectDocuments;

  const projectInput = await loadDocuments(input.projectId);

  const processingResult = await processProjectDocuments(
    projectInput,
    input.analyzeDocuments,
  );

  const pageSettings =
    projectInput.pageSettings ?? DEFAULT_PAGE_SETTINGS;

  const flyerContent = await generateFlyerContent(
    {
      projectInformation: projectInput.projectInformation,
      analysis: processingResult.analysis,
      pageSettings,
    },
    input.generateResponse,
  );

  return {
    projectId: input.projectId,
    pageSettings,
    analysis: processingResult.analysis,
    documents: processingResult.documents,
    flyerContent,
  };
}
