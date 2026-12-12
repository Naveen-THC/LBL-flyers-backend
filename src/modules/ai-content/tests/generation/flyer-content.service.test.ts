
import assert from "node:assert/strict";

import {
  generateFlyerContent,
} from "../../services/generation/flyer-content.service";

import type {
  DocumentAnalysis,
} from "../../schemas";

// Sample document analysis for testing.
const mockAnalysis: DocumentAnalysis = {
  productInformation: {
    productName: "Sample Product",
  },

  extractedFacts: [
    {
      field: "Product name",
      value: "Sample Product",
      sourceDocument: "sample.pdf",
      pageNumber: 1,
      supportingText: "Product name: Sample Product",
      extractionMethod: "text",
      confidence: null,
      status: "supported",
    },
  ],

  missingInformation: [],
  conflicts: [],
  uncertainInformation: [],

  sourceReferences: [
    {
      documentName: "sample.pdf",
      pageNumber: 1,
      supportingText: "Product name: Sample Product",
      extractionMethod: "text",
      confidence: null,
    },
  ],

  reviewRequired: true,
};

// Valid mock flyer response.
const mockFlyerResponse = {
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
          sourceDocument: "sample.pdf",
          pageNumber: 1,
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

// Run tests.
async function runTests() {
  console.log(
    "\n========== FLYER CONTENT GENERATION TEST ==========\n",
  );

  // Test 1: Generate flyer content using a mock response.
  const result = await generateFlyerContent(
    {
      projectInformation: {
        productName: "Sample Product",
        companyName: "Sample Company",
        therapeuticArea: "Healthcare",
        targetAudience: ["Doctors"],
        productDescription: "Sample product description.",
      },
      analysis: mockAnalysis,
    },
    async () => JSON.stringify(mockFlyerResponse),
  );

  assert.equal(result.productName, "Sample Product");
  assert.equal(result.status, "draft");
  assert.equal(result.reviewRequired, true);

  console.log(
    "PASS: Generate flyer content using mock response",
  );

  // Test 2: Reject empty response.
  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},
          analysis: mockAnalysis,
        },
        async () => "",
      ),
    /empty response/,
  );

  console.log("PASS: Reject empty response");

  // Test 3: Reject invalid JSON.
  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},
          analysis: mockAnalysis,
        },
        async () => "invalid json",
      ),
    /invalid JSON/,
  );

  console.log("PASS: Reject invalid JSON response");

  // Test 4: Reject invalid flyer content.
  const invalidFlyerResponse = {
    ...mockFlyerResponse,
    status: "approved",
  };

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},
          analysis: mockAnalysis,
        },
        async () => JSON.stringify(invalidFlyerResponse),
      ),
  );

  console.log("PASS: Reject invalid flyer content");

  // Test 5: Reject missing project information.
  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: null as never,
          analysis: mockAnalysis,
        },
        async () => JSON.stringify(mockFlyerResponse),
      ),
    /Valid project information is required/,
  );

  console.log("PASS: Reject missing project information");

  // Test 6: Reject missing document analysis.
  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},
          analysis: null as never,
        },
        async () => JSON.stringify(mockFlyerResponse),
      ),
    /Document analysis is required/,
  );

  console.log("PASS: Reject missing document analysis");

  console.log(
    "\n========== TEST SUMMARY ==========",
  );

  console.log(
    "All flyer content generation tests passed!",
  );
}

runTests().catch((error) => {
  console.error("\nFLYER CONTENT GENERATION TEST FAILED:");
  console.error(error);
  process.exitCode = 1;
});
