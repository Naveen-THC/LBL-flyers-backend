import type {
  DocumentAnalysisInput,
} from "./document-analysis.service";

import type {
  OcrBoundingBox,
  OcrExtractedWord,
} from "../extraction/ocr-extraction.service";

// Reduce unnecessary precision in layout coordinates.
// Original extracted medical text remains unchanged.
const round = (value: number): number =>
  Math.round(value * 100) / 100;

const compactBox = (box: OcrBoundingBox) => [
  round(box.x),
  round(box.y),
  round(box.width),
  round(box.height),
];

const compactWord = (word: OcrExtractedWord) => [
  word.text,
  round(word.confidence),
  ...compactBox(word.boundingBox),
];

export function optimizeDocumentAnalysisInput(
  input: DocumentAnalysisInput,
) {
  return {
    projectInformation: input.projectInformation,

    // Explain the compact layout format to the AI.
    layoutFormat: {
      textItems: [
        "text",
        "x",
        "y",
        "width",
        "height",
        "endOfLine",
        "fontName",
        "direction",
      ],

      ocrWords: [
        "text",
        "confidence",
        "x",
        "y",
        "width",
        "height",
      ],

      ocrLines: [
        "text",
        "confidence",
        "x",
        "y",
        "width",
        "height",
        "words",
      ],
    },

    documents: input.documents.map((document) => ({
      fileName: document.fileName,

      fileType: document.fileType,

      ...(document.text
        ? { text: document.text }
        : {}),

      pages: (document.pages ?? []).map((page) => {
        const lines = page.lines ?? [];
        const words = page.words ?? [];

        const nestedWords = lines.flatMap(
          (line) => line.words,
        );

        // Remove the standalone words array only
        // when exactly the same words exist in lines.
        const duplicateWords =
          JSON.stringify(words) ===
          JSON.stringify(nestedWords);

        return {
          pageNumber: page.pageNumber,

          text: page.text,

          extractionMethod:
            page.extractionMethod ?? "unknown",

          confidence: page.confidence ?? null,

          pageWidth: page.pageWidth,

          pageHeight: page.pageHeight,

          hasImages: page.hasImages,

          // Retain digital text when it differs
          // from the primary extracted text.
          ...(page.digitalText &&
          page.digitalText !== page.text
            ? {
                digitalText: page.digitalText,
              }
            : {}),

          // Preserve compact digital layout evidence.
          ...(page.textItems?.length
            ? {
                textItems: page.textItems.map(
                  (item) => [
                    item.text,
                    round(item.x),
                    round(item.y),
                    round(item.width),
                    round(item.height),
                    item.hasEOL,
                    item.fontName,
                    item.direction,
                  ],
                ),
              }
            : {}),

          // Preserve OCR lines and their nested words.
          ...(lines.length
            ? {
                ocrLines: lines.map((line) => [
                  line.text,
                  round(line.confidence),
                  ...compactBox(line.boundingBox),
                  line.words.map(compactWord),
                ]),
              }
            : {}),

          // Keep separate OCR words only when
          // they contain distinct information.
          ...(words.length && !duplicateWords
            ? {
                ocrWords: words.map(compactWord),
              }
            : {}),
        };
      }),
    })),
  };
}