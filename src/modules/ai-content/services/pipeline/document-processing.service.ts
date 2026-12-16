
import {
  extractPdfDocument,
} from "../extraction/unified-pdf-extraction.service";

import {
  extractDocxText,
} from "../extraction/docx-extraction.service";

import {
  analyzeDocuments,
  type DocumentAnalysisInput,
} from "../analysis/document-analysis.service";

import type {
  DocumentAnalysis,
} from "../../schemas/document-analysis.schema";

export interface UploadedDocument {
  fileName: string;
  fileType: "pdf" | "docx";
  buffer: Buffer;
}

export interface ProcessedDocument {
  fileName: string;
  fileType: "pdf" | "docx";
  totalPages: number | null;
  totalWords: number;
  extractionMethod: "text" | "ocr" | "mixed" | "unknown";
}

export interface DocumentProcessingResult {
  analysis: DocumentAnalysis;
  documents: ProcessedDocument[];
}

export interface FlyerProjectPageSettings {
  pageCount: number;
  pageFormat:
    | "large_format"
    | "presentation_folder"
    | "a4"
    | "us_letter"
    | "a5"
    | "half_page"
    | "quarter_page"
    | "postcard"
    | "dl"
    | "rackcard";
  orientation: "portrait" | "landscape";
}

export interface DocumentProcessingInput {
  projectInformation: Record<string, unknown>;
  documents: UploadedDocument[];
  pageSettings?: FlyerProjectPageSettings;
}

// Allows tests to supply a mock analysis function.
export type AnalyzeDocumentsFunction = (
  input: DocumentAnalysisInput,
) => Promise<DocumentAnalysis>;

export async function processProjectDocuments(
  input: DocumentProcessingInput,
  analysisFunction: AnalyzeDocumentsFunction = analyzeDocuments,
): Promise<DocumentProcessingResult> {
  if (!input.documents.length) {
    throw new Error("Please upload at least one document.");
  }

  const analysisDocuments: DocumentAnalysisInput["documents"] = [];
  const processedDocuments: ProcessedDocument[] = [];

  // Process documents one at a time to avoid
  // running multiple memory-heavy OCR jobs together.
  for (const document of input.documents) {
    if (!document.buffer || document.buffer.length === 0) {
      throw new Error(
        `Document "${document.fileName}" is empty.`,
      );
    }

    // PDF PROCESSING
    if (document.fileType === "pdf") {
      const extracted = await extractPdfDocument(
        document.buffer,
        document.fileName,
      );

      const totalWords = extracted.pages
        .map((page) => page.text)
        .join(" ")
        .split(/\s+/)
        .filter(Boolean).length;

      // Preserve all PDF extraction evidence.
      analysisDocuments.push({
        fileName: document.fileName,
        fileType: "pdf",
        pages: extracted.pages.map((page) => ({
          pageNumber: page.pageNumber,
          text: page.text,
          digitalText: page.digitalText,
          extractionMethod: page.extractionMethod,
          confidence: page.confidence,
          pageWidth: page.pageWidth,
          pageHeight: page.pageHeight,
          textItems: page.textItems,
          lines: page.lines,
          words: page.words,
          hasImages: page.hasImages,
        })),
      });

      const methods = new Set(
        extracted.pages.map((page) => page.extractionMethod),
      );

      const extractionMethod =
        methods.size > 1
          ? "mixed"
          : extracted.pages[0]?.extractionMethod ?? "unknown";

      processedDocuments.push({
        fileName: document.fileName,
        fileType: "pdf",
        totalPages: extracted.totalPages,
        totalWords,
        extractionMethod,
      });
    }

    // DOCX PROCESSING
    else if (document.fileType === "docx") {
      const extracted = await extractDocxText(
        document.buffer,
        document.fileName,
      );

      analysisDocuments.push({
        fileName: document.fileName,
        fileType: "docx",
        text: extracted.text,
      });

      processedDocuments.push({
        fileName: document.fileName,
        fileType: "docx",
        totalPages: null,
        totalWords: extracted.totalWords,
        extractionMethod: "unknown",
      });
    }

    // UNSUPPORTED DOCUMENT TYPE
    else {
      throw new Error(
        `Unsupported document type: ${document.fileType}`,
      );
    }
  }

  // Use the injected analysis function.
  // Production defaults to the real analysis service.
  const analysis = await analysisFunction({
    projectInformation: input.projectInformation,
    documents: analysisDocuments,
  });

  return {
    analysis,
    documents: processedDocuments,
  };
}
