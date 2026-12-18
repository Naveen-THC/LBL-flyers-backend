import { optimizeDocumentAnalysisInput } from "./document-input-optimizer.service";

import { requestTrackedOpenAIText } from "../../../../integrations/openai-request.service";

import { DOCUMENT_ANALYSIS_SYSTEM_PROMPT } from "../../prompts/document-analysis.prompt";

import {
  validateDocumentAnalysis,
  type DocumentAnalysis,
} from "../../schemas/document-analysis.schema";

import type { ExtractedPdfTextItem } from "../extraction/pdf-extraction.service";

import type {
  OcrExtractedLine,
  OcrExtractedWord,
} from "../extraction/ocr-extraction.service";

import { ZodError } from "zod";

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
  const response = await requestTrackedOpenAIText({
    messages,

    purpose: "content",

    temperature: 0,

    context: {
      operation: "document_analysis",
    },
  });

  return response.choices[0]?.message?.content ?? null;
}

// ======================================================
// 3. ANALYZE DOCUMENTS
// ======================================================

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

  const optimizedInput = optimizeDocumentAnalysisInput(userInput);

  const originalJson = JSON.stringify(userInput);

  const optimizedJson = JSON.stringify(optimizedInput);

  const originalBytes = Buffer.byteLength(originalJson, "utf8");

  const optimizedBytes = Buffer.byteLength(optimizedJson, "utf8");
const useOptimizedInput =
  optimizedBytes < originalBytes;

const selectedJson = useOptimizedInput
  ? optimizedJson
  : originalJson;

const selectedBytes = Buffer.byteLength(
  selectedJson,
  "utf8",
);

console.log("AI Input Optimization:", {
  originalBytes,
  optimizedBytes,
  selectedBytes,

  strategy: useOptimizedInput
    ? "optimized"
    : "original",

  reductionPercent: Number(
    (
      (1 - selectedBytes / originalBytes) *
      100
    ).toFixed(2),
  ),
});
  const messages: AnalysisMessage[] = [
    {
      role: "system",

      content: DOCUMENT_ANALYSIS_SYSTEM_PROMPT,
    },

    {
      role: "user",
      content: selectedJson,
    },
  ];

  const responseContent = await generateResponse(messages);

  // Step 1: Verify response availability.
  if (!responseContent?.trim()) {
    console.error("Document Analysis: Empty AI response.");

    throw new Error("AI returned an empty analysis response.");
  }

  console.log("Document Analysis: Response received.", {
    responseLength: responseContent.length,
  });

  // Step 2: Parse JSON.
  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(responseContent);

    console.log("Document Analysis: JSON parsing successful.");
  } catch {
    console.error("Document Analysis: Invalid JSON response.");

    throw new Error("AI returned invalid JSON.");
  }

  // Step 3: Validate response against Zod schema.
  try {
    const validatedAnalysis = validateDocumentAnalysis(parsedResponse);

    console.log("Document Analysis: Zod validation successful.");

    return validatedAnalysis;
  } catch (error) {
    if (error instanceof ZodError) {
      console.error(
        "Document Analysis Schema Validation Failed:",
        error.issues.map((issue) => ({
          path: issue.path.map(String).join("."),
          code: issue.code,
        })),
      );
    } else {
      console.error("Unexpected document analysis validation error.");
    }

    throw error;
  }
}
