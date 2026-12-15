import {
  requestTrackedOpenAIText,
} from "../../../../integrations/openai-request.service";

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

// ======================================================
// 1. INPUT TYPES
// ======================================================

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

// ======================================================
// 2. DEFAULT TRACKED OPENAI REQUEST
// ======================================================

async function requestOpenAIResponse(
  messages: AnalysisMessage[],
): Promise<string | null> {
  const response =
    await requestTrackedOpenAIText({
      messages,

      purpose: "content",

      temperature: 0,

      context: {
        operation: "document_analysis",
      },
    });

  return (
    response.choices[0]?.message?.content ??
    null
  );
}

// ======================================================
// 3. ANALYZE DOCUMENTS
// ======================================================

export async function analyzeDocuments(
  input: DocumentAnalysisInput,

  generateResponse: GenerateAnalysisResponse =
    requestOpenAIResponse,
): Promise<DocumentAnalysis> {
  if (
    !input.documents ||
    input.documents.length === 0
  ) {
    throw new Error(
      "At least one document is required.",
    );
  }

  if (
    !input.projectInformation ||
    typeof input.projectInformation !== "object" ||
    Array.isArray(input.projectInformation)
  ) {
    throw new Error(
      "Valid project information is required.",
    );
  }

  const documentContent = input.documents.map(
    (document) => {
      if (!document.fileName?.trim()) {
        throw new Error(
          "Every document must have a file name.",
        );
      }

      return {
        fileName: document.fileName,

        fileType: document.fileType,

        pages: document.pages ?? [],

        text: document.text ?? "",
      };
    },
  );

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

  const responseContent =
    await generateResponse(messages);

  if (!responseContent?.trim()) {
    throw new Error(
      "AI returned an empty analysis response.",
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(responseContent);

  } catch {
    throw new Error(
      "AI returned invalid JSON.",
    );
  }

  return validateDocumentAnalysis(
    parsedResponse,
  );
}