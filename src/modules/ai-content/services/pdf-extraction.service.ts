
export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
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

  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = getDocument({
    data: new Uint8Array(fileBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const pages: ExtractedPdfPage[] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const textContent = await page.getTextContent();

      const text = textContent.items
        .filter(
          (item): item is typeof item & { str: string } =>
            "str" in item,
        )
        .map((item) => item.str)
        .join(" ")
        .trim();

      pages.push({
        pageNumber,
        text,
      });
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
