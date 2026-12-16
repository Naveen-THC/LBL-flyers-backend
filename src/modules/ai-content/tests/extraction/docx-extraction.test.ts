
import fs from "node:fs";
import path from "node:path";
import { extractDocxText } from "../../services/extraction/docx-extraction.service";

interface TestCase {
  name: string;
  fileName: string;
  expected: "success" | "error";
  expectedText?: string;
}

const testCases: TestCase[] = [
  {
    name: "DOCX with headings and paragraphs",
    fileName: "01-headings-and-paragraphs.docx",
    expected: "success",
    expectedText: "Sample Medical Device",
  },
  {
    name: "DOCX with tables",
    fileName: "02-table-content.docx",
    expected: "success",
    expectedText: "BATCH-2026-01",
  },
  {
    name: "DOCX containing only an image",
    fileName: "03-image-only.docx",
    expected: "error",
  },
  {
    name: "Empty DOCX",
    fileName: "04-empty.docx",
    expected: "error",
  },
  {
    name: "Invalid or corrupted DOCX",
    fileName: "05-invalid.docx",
    expected: "error",
  },
];

async function testDocxExtraction() {
  let passed = 0;
  let failed = 0;

  console.log("\n========== DOCX EDGE CASE TESTING ==========");

  for (const testCase of testCases) {
    const filePath = path.resolve(
      process.cwd(),
      "test-files",
      testCase.fileName
    );

    console.log(`\n---------- ${testCase.name} ----------`);

    try {
      if (!fs.existsSync(filePath)) {
        throw new Error(`Test file not found: ${testCase.fileName}`);
      }

      const fileBuffer = fs.readFileSync(filePath);

      const result = await extractDocxText(
        fileBuffer,
        testCase.fileName
      );

      if (testCase.expected === "error") {
        console.log("FAIL: Expected an error, but extraction succeeded.");
        failed++;
        continue;
      }

      if (
        testCase.expectedText &&
        !result.text.includes(testCase.expectedText)
      ) {
        console.log("FAIL: Expected text was not found.");
        console.log("Expected:", testCase.expectedText);
        console.log("Actual text:", result.text);
        failed++;
        continue;
      }

      console.log("PASS: DOCX extracted successfully.");
      console.log("File:", result.fileName);
      console.log("Total words:", result.totalWords);
      console.log("Extracted text:");
      console.log(result.text);

      passed++;
    } catch (error) {
      if (testCase.expected === "error") {
        console.log("PASS: Expected error handled correctly.");
        console.log(
          "Error:",
          error instanceof Error ? error.message : error
        );
        passed++;
      } else {
        console.log("FAIL: Unexpected extraction error.");
        console.log(
          "Error:",
          error instanceof Error ? error.message : error
        );
        failed++;
      }
    }
  }

  console.log("\n========== FINAL TEST SUMMARY ==========");
  console.log("Total tests:", testCases.length);
  console.log("Passed:", passed);
  console.log("Failed:", failed);

  if (failed > 0) {
    console.log("\nSome tests need attention.");
    process.exitCode = 1;
  } else {
    console.log("\nAll DOCX edge-case tests passed!");
  }
}

testDocxExtraction().catch((error) => {
  console.error("DOCX test execution failed:", error);
  process.exitCode = 1;
});
