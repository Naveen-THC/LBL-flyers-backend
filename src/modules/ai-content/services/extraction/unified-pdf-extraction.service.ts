
import {
  extractPdfText,
  type ExtractedPdfPage,
  type ExtractedPdfTextItem,
} from "./pdf-extraction.service";

import {
  extractScannedPdfText,
  type OcrExtractedLine,
  type OcrExtractedWord,
} from "./ocr-extraction.service";

export interface UnifiedPdfPage {
  pageNumber: number;

  // Main text used by the next processing stage.
  text: string;

  // Original selectable PDF text, retained for comparison.
  digitalText: string;

  extractionMethod: "text" | "ocr" | "mixed";
  confidence: number | null;

  // Original PDF page dimensions.
  pageWidth: number;
  pageHeight: number;

  // Evidence from digital PDF extraction.
  textItems: ExtractedPdfTextItem[];

  // Evidence from OCR extraction.
  lines: OcrExtractedLine[];
  words: OcrExtractedWord[];

  // Indicates whether PDF.js detected images on this page.
  hasImages: boolean;
}

export interface UnifiedPdfDocument {
  fileName: string;
  totalPages: number;
  pages: UnifiedPdfPage[];
}

const MINIMUM_TEXT_LENGTH = 30;

function needsOcr(page: ExtractedPdfPage): boolean {
  const meaningfulText = page.text
    .replace(/\s+/g, " ")
    .trim();

  return (
    meaningfulText.length < MINIMUM_TEXT_LENGTH ||
    page.hasImages
  );
}

function createTextPage(
  page: ExtractedPdfPage,
): UnifiedPdfPage {
  return {
    pageNumber: page.pageNumber,
    text: page.text,
    digitalText: page.text,
    extractionMethod: "text",
    confidence: null,
    pageWidth: page.pageWidth,
    pageHeight: page.pageHeight,
    textItems: page.textItems,
    lines: [],
    words: [],
    hasImages: page.hasImages,
  };
}

export async function extractPdfDocument(
  fileBuffer: Buffer,
  fileName: string,
): Promise<UnifiedPdfDocument> {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new Error("PDF file is empty.");
  }

  // Step 1: Extract selectable text and its positions.
  const textDocument = await extractPdfText(
    fileBuffer,
    fileName,
  );

  // Step 2: Identify pages that need OCR.
  const pagesNeedingOcr = textDocument.pages.filter(
    needsOcr,
  );

  // Step 3: If no page needs OCR, return digital extraction.
  if (pagesNeedingOcr.length === 0) {
    return {
      fileName,
      totalPages: textDocument.totalPages,
      pages: textDocument.pages.map(createTextPage),
    };
  }

  // Step 4: OCR the PDF.
  // The current OCR service processes the complete PDF.
  const ocrDocument = await extractScannedPdfText(
    fileBuffer,
    fileName,
  );

  const ocrPages = new Map(
    ocrDocument.pages.map((page) => [
      page.pageNumber,
      page,
    ]),
  );

  // Step 5: Combine digital and OCR evidence page by page.
  const pages: UnifiedPdfPage[] = textDocument.pages.map(
    (page) => {
      const shouldUseOcr = needsOcr(page);

      // Pages that do not need OCR retain their digital text.
      if (!shouldUseOcr) {
        return createTextPage(page);
      }

      const ocrPage = ocrPages.get(page.pageNumber);

      // Keep the digital text if OCR returned no usable text.
      const ocrText = ocrPage?.text.trim() ?? "";
      const digitalText = page.text.trim();

      const hasDigitalText = digitalText.length > 0;
      const hasOcrText = ocrText.length > 0;

      return {
        pageNumber: page.pageNumber,

        // Prefer OCR text when available because OCR processed
        // the complete rendered page.
        text: hasOcrText ? ocrText : page.text,

        // Preserve the original selectable text separately.
        digitalText: page.text,

        extractionMethod:
          hasDigitalText && hasOcrText
            ? "mixed"
            : hasOcrText
              ? "ocr"
              : "text",

        // Digital extraction has no OCR confidence score.
        confidence: hasOcrText
          ? ocrPage?.confidence ?? null
          : null,

        pageWidth: page.pageWidth,
        pageHeight: page.pageHeight,

        // Keep both kinds of extraction evidence.
        textItems: page.textItems,
        lines: ocrPage?.lines ?? [],
        words: ocrPage?.words ?? [],

        hasImages: page.hasImages,
      };
    },
  );

  return {
    fileName,
    totalPages: textDocument.totalPages,
    pages,
  };
}
