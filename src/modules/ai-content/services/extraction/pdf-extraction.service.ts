
import type { PDFPageProxy } from "pdfjs-dist";

export interface ExtractedPdfTextItem {
  text: string;

  // Position and size in PDF page coordinates (points).
  x: number;
  y: number;
  width: number;
  height: number;

  fontName: string;
  direction: string;
  hasEOL: boolean;
}

export interface ExtractedPdfPage {
  pageNumber: number;

  // Backwards-compatible plain text.
  text: string;

  // Structured text with its original page position.
  textItems: ExtractedPdfTextItem[];

  pageWidth: number;
  pageHeight: number;

  hasImages: boolean;
}

export interface ExtractedPdfDocument {
  fileName: string;
  totalPages: number;
  pages: ExtractedPdfPage[];
}

export async function extractPdfText(
  fileBuffer: Buffer,
  fileName: string,
): Promise<ExtractedPdfDocument> {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new Error("PDF file is empty.");
  }

  const { getDocument, OPS } = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );

  const loadingTask = getDocument({
    data: new Uint8Array(fileBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;

  const pages: ExtractedPdfPage[] = [];

  try {
    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const page: PDFPageProxy = await pdf.getPage(pageNumber);

      try {
        // Get page dimensions.
        const viewport = page.getViewport({
          scale: 1,
        });

        // Extract selectable text.
        const textContent = await page.getTextContent();

        const textItems: ExtractedPdfTextItem[] =
          textContent.items.flatMap((item) => {
            if (
              !("str" in item) ||
              !("transform" in item)
            ) {
              return [];
            }

            const transform = item.transform;

            return [
              {
                text: item.str,

                x: transform[4] ?? 0,
                y: transform[5] ?? 0,

                width: item.width,
                height: item.height,

                fontName: item.fontName,
                direction: item.dir,
                hasEOL: item.hasEOL,
              },
            ];
          });

        // Preserve line breaks where PDF.js identifies them.
        const text = textItems
          .map((item) =>
            item.text + (item.hasEOL ? "\n" : " "),
          )
          .join("")
          .trim();

        // Detect images on the page.
        const operatorList = await page.getOperatorList();

        const imageOperations = [
          OPS.paintImageXObject,
          OPS.paintInlineImageXObject,
          OPS.paintImageMaskXObject,
          OPS.paintImageMaskXObjectGroup,
        ];

        const hasImages = operatorList.fnArray.some(
          (operation) =>
            imageOperations.includes(operation),
        );

        pages.push({
          pageNumber,
          text,
          textItems,
          pageWidth: viewport.width,
          pageHeight: viewport.height,
          hasImages,
        });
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
    await loadingTask.destroy();
  }
}
