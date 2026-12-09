
import {
  processProjectDocuments,
  type AnalyzeDocumentsFunction,
  type DocumentProcessingInput,
  type DocumentProcessingResult,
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

  // Injected analysis function. Use a mock until the AI provider
  // is approved and configured by the company.
  analyzeDocuments: AnalyzeDocumentsFunction;

  // Injected content-generation function.
  generateResponse: GenerateFlyerContentResponse;

  // Optional loader injection for testing.
  loadProjectDocuments?: LoadProjectDocumentsFunction;
}

export interface FlyerGenerationPipelineResult
  extends DocumentProcessingResult {
  projectId: string;
  flyerContent: FlyerContent;
}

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

  // Step 1: Load project information and reference documents.
  const loadDocuments =
    input.loadProjectDocuments ?? loadLblProjectDocuments;

  const projectInput = await loadDocuments(input.projectId);

  // Step 2: Extract documents and analyse their contents.
  const processingResult = await processProjectDocuments(
    projectInput,
    input.analyzeDocuments,
  );

  // Step 3: Generate flyer content from project information
  // and the validated document analysis.
  const flyerContent = await generateFlyerContent(
    {
      projectInformation: projectInput.projectInformation,
      analysis: processingResult.analysis,
    },
    input.generateResponse,
  );

  // Step 4: Return the complete result.
  return {
    projectId: input.projectId,
    analysis: processingResult.analysis,
    documents: processingResult.documents,
    flyerContent,
  };
}
