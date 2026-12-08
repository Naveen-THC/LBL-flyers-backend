
import fs from "node:fs";
import path from "node:path";
import { extractScannedPdfText } from "../../services/extraction/ocr-extraction.service";

async function testOcrExtraction() {
  const filePath = path.resolve(
    process.cwd(),
    "test-files/scanned-sample.pdf"
  );

  if (!fs.existsSync(filePath)) {
    throw new Error("Test PDF not found.");
  }

  const fileBuffer = fs.readFileSync(filePath);

  const result = await extractScannedPdfText(
    fileBuffer,
    "scanned-sample.pdf"
  );

  console.log("\n========== OCR SERVICE TEST ==========");
  console.log("File:", result.fileName);
  console.log("Total pages:", result.totalPages);

  for (const page of result.pages) {
    console.log(`\nPage ${page.pageNumber}`);
    console.log("Confidence:", page.confidence);
    console.log("Extracted text:", page.text);
  }

  console.log("\n========== TEST COMPLETE ==========");
}

testOcrExtraction().catch(console.error);
