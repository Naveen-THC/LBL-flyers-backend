
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  processProjectDocuments,
  type AnalyzeDocumentsFunction,
} from "../../services/pipeline/document-processing.service";

import type {
  DocumentAnalysisInput,
} from "../../services/analysis/document-analysis.service";

import {
  validateDocumentAnalysis,
} from "../../schemas/document-analysis.schema";

const testFilesDirectory = path.resolve(
  process.cwd(),
  "test-files",
);

function readTestFile(fileName: string): Buffer {
  return readFileSync(
    path.join(testFilesDirectory, fileName),
  );
}

async function runTests() {
  console.log(
    "\n========== DOCUMENT PROCESSING PIPELINE TEST ==========\n",
  );

  const mockAnalysis = validateDocumentAnalysis({
    productInformation: {},
    extractedFacts: [],
    missingInformation: [],
    conflicts: [],
    uncertainInformation: [],
    sourceReferences: [],
    reviewRequired: true,
  });

  let capturedInput: DocumentAnalysisInput | null = null;

  const mockAnalyze: AnalyzeDocumentsFunction = async (
    input,
  ) => {
    capturedInput = input;
    return mockAnalysis;
  };

  // TEST 1: Reject empty document input.
  await assert.rejects(
    () =>
      processProjectDocuments(
        {
          projectInformation: {},
          documents: [],
        },
        mockAnalyze,
      ),
    /Please upload at least one document/,
  );

  console.log("PASS: Reject empty document input");

  // TEST 2: Process digital PDF, scanned PDF and DOCX.
  const result = await processProjectDocuments(
    {
      projectInformation: {
        productName: "Pipeline Test Product",
      },
      documents: [
        {
          fileName: "sample.pdf",
          fileType: "pdf",
          buffer: readTestFile("sample.pdf"),
        },
        {
          fileName: "sparse-text-scanned-content-test.pdf",
          fileType: "pdf",
          buffer: readTestFile(
            "sparse-text-scanned-content-test.pdf",
          ),
        },
        {
          fileName: "01-headings-and-paragraphs.docx",
          fileType: "docx",
          buffer: readTestFile(
            "01-headings-and-paragraphs.docx",
          ),
        },
      ],
    },
    mockAnalyze,
  );

  console.log("PASS: Process PDF and DOCX documents");

  // TEST 3: Verify analysis function received documents.
  assert.ok(
    capturedInput,
    "Analysis input was not received",
  );

  const analysisInput =
    capturedInput as DocumentAnalysisInput;

  assert.equal(analysisInput.documents.length, 3);

  console.log("PASS: All documents reached analysis");

  // TEST 4: Verify digital PDF evidence.
  const digitalPdf = analysisInput.documents.find(
    (document) => document.fileName === "sample.pdf",
  );

  assert.ok(digitalPdf, "Digital PDF was not found");

  assert.ok(
    digitalPdf.pages?.length,
    "Digital PDF pages are missing",
  );

  const digitalPage = digitalPdf.pages[0];

  assert.ok(
    digitalPage.text.length > 0,
    "Digital PDF text is missing",
  );

  assert.ok(
    digitalPage.digitalText?.length,
    "Digital PDF selectable text is missing",
  );

  assert.ok(
    digitalPage.textItems?.length,
    "Digital PDF text positions are missing",
  );

  assert.ok(
    digitalPage.pageWidth,
    "Digital PDF page width is missing",
  );

  assert.ok(
    digitalPage.pageHeight,
    "Digital PDF page height is missing",
  );

  console.log(
    "PASS: Digital PDF text and positions preserved",
  );

  // TEST 5: Verify OCR evidence.
  const scannedPdf = analysisInput.documents.find(
    (document) =>
      document.fileName ===
      "sparse-text-scanned-content-test.pdf",
  );

  assert.ok(
    scannedPdf,
    "Scanned PDF was not found",
  );

  assert.ok(
    scannedPdf.pages?.length,
    "Scanned PDF pages are missing",
  );

  const ocrPage = scannedPdf.pages.find(
    (page) =>
      page.extractionMethod === "mixed" ||
      page.extractionMethod === "ocr",
  );

  assert.ok(
    ocrPage,
    "OCR page was not found",
  );

  // Print debug information before assertions.
  console.log("\n--- OCR PAGE DEBUG ---");
  console.log("Extraction method:", ocrPage.extractionMethod);
  console.log("Confidence:", ocrPage.confidence);
  console.log("OCR text:", ocrPage.text);
  console.log("Lines:", ocrPage.lines?.length);
  console.log("Words:", ocrPage.words?.length);

  assert.ok(
    typeof ocrPage.confidence === "number",
    "OCR confidence must be a number",
  );

  assert.ok(
    ocrPage.confidence >= 0 &&
      ocrPage.confidence <= 100,
    "OCR confidence must be between 0 and 100",
  );

  assert.ok(
    ocrPage.text.length > 0,
    "OCR text is missing",
  );

  assert.ok(
    ocrPage.lines?.length,
    `OCR lines are missing. Extraction method: ${ocrPage.extractionMethod}`,
  );

  assert.ok(
    ocrPage.words?.length,
    "OCR words are missing",
  );

  assert.ok(
    ocrPage.words.every(
      (word) =>
        typeof word.text === "string" &&
        word.text.trim().length > 0 &&
        word.boundingBox !== undefined,
    ),
    "OCR words must contain text and position information",
  );

  console.log(
    "PASS: OCR text, lines, words and confidence preserved",
  );

  // TEST 6: Verify DOCX extracted text.
  const docx = analysisInput.documents.find(
    (document) =>
      document.fileName ===
      "01-headings-and-paragraphs.docx",
  );

  assert.ok(
    docx,
    "DOCX document was not found",
  );

  assert.ok(
    docx.text?.length,
    "DOCX extracted text is missing",
  );

  console.log(
    "PASS: DOCX extracted text reached analysis",
  );

  // TEST 7: Verify processed document metadata.
  assert.equal(result.documents.length, 3);

  assert.equal(
    result.documents.find(
      (document) => document.fileName === "sample.pdf",
    )?.fileType,
    "pdf",
  );

  assert.equal(
    result.documents.find(
      (document) =>
        document.fileName ===
        "01-headings-and-paragraphs.docx",
    )?.fileType,
    "docx",
  );

  console.log(
    "PASS: Processed document metadata returned",
  );

  // TEST 8: Verify mock analysis response.
  assert.equal(result.analysis, mockAnalysis);
  assert.equal(result.analysis.reviewRequired, true);

  console.log("PASS: Mock analysis response returned");
  console.log("PASS: Human review requirement preserved");

  console.log(
    "\n========== PIPELINE TEST SUMMARY ==========",
  );

  console.log(
    "All document processing pipeline tests passed!",
  );
}

runTests().catch((error: unknown) => {
  console.error("\nPIPELINE TEST FAILED:");

  if (error instanceof Error) {
    console.error(error.stack ?? error.message);
  } else {
    console.error(error);
  }

  process.exitCode = 1;
});
