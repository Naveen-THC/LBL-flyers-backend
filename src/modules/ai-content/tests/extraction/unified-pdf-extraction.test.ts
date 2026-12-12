
import fs from "node:fs";
import path from "node:path";
import { extractPdfDocument } from "../../services/extraction/unified-pdf-extraction.service";

async function testUnifiedPdfExtraction() {
const filePath = path.resolve(
  process.cwd(),
  "test-files/sparse-text-scanned-content-test.pdf"
);

  console.log("Current directory:", process.cwd());
  console.log("Resolved PDF path:", filePath);
  console.log("File exists:", fs.existsSync(filePath));

  if (!fs.existsSync(filePath)) {
    throw new Error("Test PDF not found.");
  }

  const fileBuffer = fs.readFileSync(filePath);

  const result = await extractPdfDocument(
    fileBuffer,
    "normal-text-sample.pdf"
  );

  console.log("\n========== UNIFIED PDF EXTRACTION TEST ==========");
  console.log("File:", result.fileName);
  console.log("Total pages:", result.totalPages);

  for (const page of result.pages) {
    console.log(`\nPage ${page.pageNumber}`);
    console.log("Method:", page.extractionMethod);
    console.log("Confidence:", page.confidence ?? "N/A");
    console.log("Text:", page.text);
  }

  console.log("\n========== TEST COMPLETE ==========");
}

testUnifiedPdfExtraction().catch(console.error);
