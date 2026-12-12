
import { openaiClient } from "../../../../integrations/openai.client";
import { env } from "../../../../config";

import {
  DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
} from "../../prompts/document-analysis.prompt";

import {
  validateDocumentAnalysis,
  type DocumentAnalysis,
} from "../../schemas/document-analysis.schema";

import type {
  ExtractedPdfTextItem,
} from "../extraction/pdf-extraction.service";

import type {
  OcrExtractedLine,
  OcrExtractedWord,
} from "../extraction/ocr-extraction.service";

export interface DocumentAnalysisPageInput {
  pageNumber: number;
  text: string;
  digitalText?: string;
  extractionMethod?: "text" | "ocr" | "mixed";
  confidence?: number | null;

  pageWidth?: number;
  pageHeight?: number;
  textItems?: ExtractedPdfTextItem[];
  lines?: OcrExtractedLine[];
  words?: OcrExtractedWord[];
  hasImages?: boolean;
}

export interface DocumentAnalysisInput {
  projectInformation: Record<string, unknown>;

  documents: Array<{
    fileName: string;
    fileType: "pdf" | "docx";
    pages?: DocumentAnalysisPageInput[];
    text?: string;
  }>;
}

type AnalysisMessage = {
  role: "system" | "user";
  content: string;
};

type GenerateAnalysisResponse = (
  messages: AnalysisMessage[],
) => Promise<string | null>;

// Real OpenAI implementation.
// Mock tests can inject their own response function.
async function requestOpenAIResponse(
  messages: AnalysisMessage[],
): Promise<string | null> {
  if (!openaiClient) {
    throw new Error(
      "OpenAI API key is not configured. Please configure OPENAI_API_KEY.",
    );
  }

  try {
    const response = await openaiClient.chat.completions.create({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0,
      response_format: {
        type: "json_object",
      },
      messages,
    });

    return response.choices[0]?.message?.content ?? null;
  } catch (error) {
    console.error("OpenAI document analysis failed:", error);

    throw new Error(
      "Unable to analyse documents using OpenAI. Please try again later.",
    );
  }
}

export async function analyzeDocuments(
  input: DocumentAnalysisInput,
  generateResponse: GenerateAnalysisResponse = requestOpenAIResponse,
): Promise<DocumentAnalysis> {
  if (!input.documents || input.documents.length === 0) {
    throw new Error("At least one document is required.");
  }

  if (
    !input.projectInformation ||
    typeof input.projectInformation !== "object" ||
    Array.isArray(input.projectInformation)
  ) {
    throw new Error("Valid project information is required.");
  }

  const documentContent = input.documents.map((document) => {
    if (!document.fileName?.trim()) {
      throw new Error("Every document must have a file name.");
    }

    return {
      fileName: document.fileName,
      fileType: document.fileType,
      pages: document.pages ?? [],
      text: document.text ?? "",
    };
  });

  const userInput = {
    projectInformation: input.projectInformation,
    documents: documentContent,
  };

  const messages: AnalysisMessage[] = [
    {
      role: "system",
      content: DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: JSON.stringify(userInput),
    },
  ];

  const responseContent = await generateResponse(messages);

  if (!responseContent?.trim()) {
    throw new Error("AI returned an empty analysis response.");
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(responseContent);
  } catch {
    throw new Error("AI returned invalid JSON.");
  }

  return validateDocumentAnalysis(parsedResponse);
}
