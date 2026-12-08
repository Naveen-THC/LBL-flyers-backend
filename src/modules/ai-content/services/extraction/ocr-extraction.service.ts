
import { createCanvas } from "@napi-rs/canvas";
import { createWorker, PSM } from "tesseract.js";

export interface OcrBoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrExtractedWord {
  text: string;
  confidence: number;
  boundingBox: OcrBoundingBox;
}

export interface OcrExtractedLine {
  text: string;
  confidence: number;
  boundingBox: OcrBoundingBox;
  words: OcrExtractedWord[];
}

export interface OcrExtractedPage {
  pageNumber: number;
  text: string;
  confidence: number;
  pageWidth: number;
  pageHeight: number;
  lines: OcrExtractedLine[];
  words: OcrExtractedWord[];
}

export interface OcrExtractedDocument {
  fileName: string;
  totalPages: number;
  pages: OcrExtractedPage[];
}

interface TesseractWord {
  text?: string;
  confidence?: number;
  bbox?: {
    x0?: number;
    y0?: number;
    x1?: number;
    y1?: number;
  };
}

interface TesseractLine {
  text?: string;
  confidence?: number;
  bbox?: {
    x0?: number;
    y0?: number;
    x1?: number;
    y1?: number;
  };
  words?: TesseractWord[];
}

interface TesseractBlock {
  paragraphs?: Array<{
    lines?: TesseractLine[];
  }>;
}

interface TesseractResultData {
  text: string;
  confidence: number;
  blocks?: TesseractBlock[];
}

function toPdfBoundingBox(
  bbox: TesseractWord["bbox"],
  scale: number,
  pageHeight: number,
): OcrBoundingBox {
  const x0 = bbox?.x0 ?? 0;
  const y0 = bbox?.y0 ?? 0;
  const x1 = bbox?.x1 ?? 0;
  const y1 = bbox?.y1 ?? 0;

  return {
    x: x0 / scale,
    y: pageHeight - y1 / scale,
    width: Math.max(0, (x1 - x0) / scale),
    height: Math.max(0, (y1 - y0) / scale),
  };
}

export async function extractScannedPdfText(
  fileBuffer: Buffer,
  fileName: string,
): Promise<OcrExtractedDocument> {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new Error("PDF file is empty.");
  }

  const scale = 3;

  const { getDocument } = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );

  const loadingTask = getDocument({
    data: new Uint8Array(fileBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pages: OcrExtractedPage[] = [];

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;

  try {
    worker = await createWorker("eng");

    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
    });

    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);

      try {
        const viewport = page.getViewport({ scale });

        const pageWidth = viewport.width / scale;
        const pageHeight = viewport.height / scale;

        const canvas = createCanvas(
          Math.ceil(viewport.width),
          Math.ceil(viewport.height),
        );

        const context = canvas.getContext("2d");

        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext:
            context as unknown as CanvasRenderingContext2D,
          viewport,
        }).promise;

        const imageBuffer = canvas.toBuffer("image/png");

        // Explicitly request structured OCR blocks.
        const result = await worker.recognize(
          imageBuffer,
          {},
          {
            blocks: true,
          },
        );

        const data =
          result.data as unknown as TesseractResultData;

        const extractedLines: OcrExtractedLine[] = [];

        for (const block of data.blocks ?? []) {
          for (const paragraph of block.paragraphs ?? []) {
            for (const line of paragraph.lines ?? []) {
              const lineWords = (line.words ?? [])
                .filter((word) => Boolean(word.text?.trim()))
                .map(
                  (word): OcrExtractedWord => ({
                    text: word.text?.trim() ?? "",
                    confidence: word.confidence ?? 0,
                    boundingBox: toPdfBoundingBox(
                      word.bbox,
                      scale,
                      pageHeight,
                    ),
                  }),
                );

              const lineText =
                line.text?.trim() ||
                lineWords.map((word) => word.text).join(" ");

              if (!lineText) {
                continue;
              }

              extractedLines.push({
                text: lineText,
                confidence: line.confidence ?? 0,
                boundingBox: toPdfBoundingBox(
                  line.bbox,
                  scale,
                  pageHeight,
                ),
                words: lineWords,
              });
            }
          }
        }

        const extractedWords = extractedLines.flatMap(
          (line) => line.words,
        );

        pages.push({
          pageNumber,
          text: data.text.trim(),
          confidence: data.confidence,
          pageWidth,
          pageHeight,
          lines: extractedLines,
          words: extractedWords,
        });

        console.log(
          `OCR page ${pageNumber}: ${extractedLines.length} lines, ${extractedWords.length} words`,
        );
      } finally {
        page.cleanup();
      }
    }

    return {
      fileName,
      totalPages: pdf.numPages,
      pages,
    };
  } finally {
    if (worker) {
      await worker.terminate();
    }

    await loadingTask.destroy();
  }
}
