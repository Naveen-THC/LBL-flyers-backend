
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractPdfText } from "../../services/extraction/pdf-extraction.service";

async function testPdfExtraction() {
  try {
    const pdfPath = path.resolve(
      process.cwd(),
      "test-files",
      "sample.pdf",
    );

    console.log("Reading PDF from:", pdfPath);

    const fileBuffer = await readFile(pdfPath);

    const result = await extractPdfText(
      fileBuffer,
      "sample.pdf",
    );

    console.log("\nPDF extraction successful!");
    console.log("File:", result.fileName);
    console.log("Total pages:", result.totalPages);

    for (const page of result.pages) {
      console.log(`\n--- Page ${page.pageNumber} ---`);
      console.log(page.text || "[No selectable text found]");
    }
  } catch (error) {
    console.error("PDF extraction failed:", error);
  }
}

testPdfExtraction();
