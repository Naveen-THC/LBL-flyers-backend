
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import {
  generateLblFlyerContent,
} from "../../services/pipeline/flyer-generation-pipeline.service";

import type {
  DocumentAnalysisInput,
} from "../../services/analysis/document-analysis.service";

import {
  validateDocumentAnalysis,
} from "../../schemas/document-analysis.schema";

import type {
  FlyerContent,
} from "../../schemas/flyer-content.schema";

const testFilesDirectory = path.resolve(
  process.cwd(),
  "test-files",
);

function readTestFile(fileName: string): Buffer {
  return readFileSync(
    path.join(testFilesDirectory, fileName),
  );
}

const mockAnalysis = validateDocumentAnalysis({
  productInformation: {
    productName: "Sample Product",
  },
  extractedFacts: [
    {
      field: "Product name",
      value: "Sample Product",
      sourceDocument: "01-headings-and-paragraphs.docx",
      pageNumber: null,
      supportingText: "Product name: Sample Product",
      extractionMethod: "unknown",
      confidence: null,
      status: "supported",
    },
  ],
  missingInformation: [],
  conflicts: [],
  uncertainInformation: [],
  sourceReferences: [
    {
      documentName: "01-headings-and-paragraphs.docx",
      pageNumber: null,
      supportingText: "Product name: Sample Product",
      extractionMethod: "unknown",
      confidence: null,
    },
  ],
  reviewRequired: true,
});

const mockFlyerResponse: FlyerContent = {
  productName: "Sample Product",
  headline: "Discover Sample Product",
  subheadline: "Product information from supplied sources.",
  sections: [
    {
      sectionType: "product_overview",
      heading: "Product Overview",
      content: "Sample Product information from the source.",
      sourceReferences: [
        {
          sourceType: "reference_document",
          sourceDocument: "01-headings-and-paragraphs.docx",
          pageNumber: null,
          supportingText: "Product name: Sample Product",
        },
      ],
    },
  ],
  disclaimer:
    "Content requires appropriate human medical review and approval before publication.",
  reviewRequired: true,
  status: "draft",
};

async function runTests() {
  console.log(
    "\n========== FLYER GENERATION PIPELINE TEST ==========\n",
  );

  const projectInformation = {
    productName: "Sample Product",
    companyName: "Sample Company",
    therapeuticArea: "Healthcare",
    targetAudience: ["Doctors"],
    productDescription: "Sample product description.",
  };

  let loaderCalled = false;
  let analysisInput: DocumentAnalysisInput | null = null;
  let generationMessages: Array<{
    role: "system" | "user";
    content: string;
  }> | null = null;

  // TEST 1: Complete pipeline execution.
  const result = await generateLblFlyerContent({
    projectId: "test-project-001",

    loadProjectDocuments: async (projectId) => {
      loaderCalled = true;

      assert.equal(projectId, "test-project-001");

      return {
        projectInformation,
        documents: [
          {
            fileName: "01-headings-and-paragraphs.docx",
            fileType: "docx",
            buffer: readTestFile(
              "01-headings-and-paragraphs.docx",
            ),
          },
        ],
      };
    },

    analyzeDocuments: async (input) => {
      analysisInput = input;
      return mockAnalysis;
    },

    generateResponse: async (messages) => {
      generationMessages = messages;
      return JSON.stringify(mockFlyerResponse);
    },
  });

  console.log("PASS: Complete pipeline executed");

  // TEST 2: Verify project documents were loaded.
  assert.equal(loaderCalled, true);

  console.log("PASS: Project documents loaded");

  // TEST 3: Verify extracted documents reached analysis.
  assert.ok(analysisInput);

  const capturedAnalysisInput =
    analysisInput as DocumentAnalysisInput;

  assert.equal(
    capturedAnalysisInput.documents.length,
    1,
  );

  assert.ok(
    capturedAnalysisInput.documents[0].text?.length,
  );

  console.log(
    "PASS: Extracted document reached analysis",
  );

  // TEST 4: Verify generation received analysis and project data.
  assert.ok(generationMessages);

  const capturedMessages = generationMessages as Array<{
    role: "system" | "user";
    content: string;
  }>;

  assert.equal(capturedMessages.length, 2);
  assert.equal(capturedMessages[0].role, "system");
  assert.equal(capturedMessages[1].role, "user");

  const generationInput = JSON.parse(
    capturedMessages[1].content,
  );

  assert.deepEqual(
    generationInput.projectInformation,
    projectInformation,
  );

  assert.deepEqual(
    generationInput.documentAnalysis,
    mockAnalysis,
  );

  console.log(
    "PASS: Project information and analysis reached generation",
  );

  // TEST 5: Verify final result.
  assert.equal(result.projectId, "test-project-001");
  assert.equal(result.analysis, mockAnalysis);
  assert.equal(result.documents.length, 1);

  assert.equal(
    result.documents[0].fileName,
    "01-headings-and-paragraphs.docx",
  );

  assert.ok(result.documents[0].totalWords > 0);

  console.log("PASS: Final document metadata returned");

  // TEST 6: Verify generated flyer content.
  assert.equal(
    result.flyerContent.productName,
    "Sample Product",
  );

  assert.equal(
    result.flyerContent.status,
    "draft",
  );

  assert.equal(
    result.flyerContent.reviewRequired,
    true,
  );

  assert.equal(
    result.flyerContent.sections.length,
    1,
  );

  console.log("PASS: Flyer content generated and validated");

  // TEST 7: Reject missing project ID.
  await assert.rejects(
    () =>
      generateLblFlyerContent({
        projectId: " ",
        analyzeDocuments: async () => mockAnalysis,
        generateResponse: async () =>
          JSON.stringify(mockFlyerResponse),
      }),
    /Project ID is required/,
  );

  console.log("PASS: Reject missing project ID");

  // TEST 8: Reject missing analysis function.
  await assert.rejects(
    () =>
      generateLblFlyerContent({
        projectId: "test-project-001",
        analyzeDocuments: null as never,
        generateResponse: async () =>
          JSON.stringify(mockFlyerResponse),
      }),
    /Document analysis function is required/,
  );

  console.log("PASS: Reject missing analysis function");

  console.log(
    "\n========== TEST SUMMARY ==========",
  );

  console.log(
    "All flyer generation pipeline tests passed!",
  );
}

runTests().catch((error: unknown) => {
  console.error(
    "\nFLYER GENERATION PIPELINE TEST FAILED:",
  );

  if (error instanceof Error) {
    console.error(error.stack ?? error.message);
  } else {
    console.error(error);
  }

  process.exitCode = 1;
});
