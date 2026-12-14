import assert from "node:assert/strict";

import {
  generateFlyerContent,
  type FlyerPageSettings,
} from "../../services/generation/flyer-content.service";

import type {
  DocumentAnalysis,
  FlyerContent,
} from "../../schemas";

// ======================================================
// 1. MOCK PAGE SETTINGS
// ======================================================

const mockPageSettings: FlyerPageSettings = {
  pageCount: 2,
  pageFormat: "a4",
  orientation: "portrait",
};

// ======================================================
// 2. MOCK DOCUMENT ANALYSIS
// ======================================================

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

// ======================================================
// 3. VALID MOCK FLYER RESPONSE
// ======================================================

const mockFlyerResponse: FlyerContent = {
  productName: "Sample Product",

  headline: "Discover Sample Product",

  subheadline:
    "Product information from supplied sources.",

  pageSettings: {
    ...mockPageSettings,
  },

  sections: [
    {
      sectionType: "product_overview",

      heading: "Product Overview",

      content:
        "Sample Product information from the source.",

      pageNumber: 1,

      sourceReferences: [
        {
          sourceType: "reference_document",

          sourceDocument: "sample.pdf",

          pageNumber: 1,

          supportingText:
            "Product name: Sample Product",
        },
      ],
    },
  ],

  contentFit: {
    requestedPageCount: mockPageSettings.pageCount,

    suggestedAdditionalPages: null,

    overflowDetected: false,

    omittedContent: [],

    compressionApplied: false,
  },

  disclaimer:
    "Content requires appropriate human medical review and approval before publication.",

  reviewRequired: true,

  status: "draft",
};

// ======================================================
// 4. RUN TESTS
// ======================================================

async function runTests() {
  console.log(
    "\n========== FLYER CONTENT GENERATION TEST ==========\n",
  );

  // TEST 1: Generate flyer content using a mock response.

  const result = await generateFlyerContent(
    {
      projectInformation: {
        productName: "Sample Product",

        companyName: "Sample Company",

        therapeuticArea: "Healthcare",

        targetAudience: ["Doctors"],

        productDescription:
          "Sample product description.",
      },

      analysis: mockAnalysis,

      pageSettings: mockPageSettings,
    },

    async () => JSON.stringify(mockFlyerResponse),
  );

  assert.equal(result.productName, "Sample Product");

  assert.equal(result.status, "draft");

  assert.equal(result.reviewRequired, true);

  assert.deepEqual(
    result.pageSettings,
    mockPageSettings,
  );

  assert.equal(
    result.sections[0]?.pageNumber,
    1,
  );

  assert.equal(
    result.contentFit.overflowDetected,
    false,
  );

  console.log(
    "PASS: Generate flyer content using mock response",
  );

  // TEST 2: Reject empty response.

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: mockAnalysis,

          pageSettings: mockPageSettings,
        },

        async () => "",
      ),

    /empty response/,
  );

  console.log("PASS: Reject empty response");

  // TEST 3: Reject invalid JSON.

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: mockAnalysis,

          pageSettings: mockPageSettings,
        },

        async () => "invalid json",
      ),

    /invalid JSON/,
  );

  console.log("PASS: Reject invalid JSON response");

  // TEST 4: Reject invalid flyer content.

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

          pageSettings: mockPageSettings,
        },

        async () =>
          JSON.stringify(invalidFlyerResponse),
      ),

    /does not match the required page-aware structure/,
  );

  console.log("PASS: Reject invalid flyer content");

  // TEST 5: Reject missing project information.

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: null as never,

          analysis: mockAnalysis,

          pageSettings: mockPageSettings,
        },

        async () =>
          JSON.stringify(mockFlyerResponse),
      ),

    /Valid project information is required/,
  );

  console.log("PASS: Reject missing project information");

  // TEST 6: Reject missing document analysis.

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: null as never,

          pageSettings: mockPageSettings,
        },

        async () =>
          JSON.stringify(mockFlyerResponse),
      ),

    /Document analysis is required/,
  );

  console.log("PASS: Reject missing document analysis");

  // TEST 7: Reject odd page count.

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: mockAnalysis,

          pageSettings: {
            ...mockPageSettings,

            pageCount: 3,
          },
        },

        async () =>
          JSON.stringify(mockFlyerResponse),
      ),

    /Valid even flyer page settings are required/,
  );

  console.log("PASS: Reject odd page count");

  // TEST 8: Reject page settings changed by AI.

  const changedPageSettingsResponse: FlyerContent = {
    ...mockFlyerResponse,

    pageSettings: {
      ...mockPageSettings,

      pageCount: 4,
    },

    contentFit: {
      ...mockFlyerResponse.contentFit,

      requestedPageCount: 4,
    },
  };

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: mockAnalysis,

          pageSettings: mockPageSettings,
        },

        async () =>
          JSON.stringify(changedPageSettingsResponse),
      ),

    /AI changed the page settings/,
  );

  console.log("PASS: Reject AI-modified page settings");

  // TEST 9: Reject invalid section page assignment.

  const invalidSectionPageResponse: FlyerContent = {
    ...mockFlyerResponse,

    sections: mockFlyerResponse.sections.map(
      (section) => ({
        ...section,

        pageNumber: 3,
      }),
    ),
  };

  await assert.rejects(
    () =>
      generateFlyerContent(
        {
          projectInformation: {},

          analysis: mockAnalysis,

          pageSettings: mockPageSettings,
        },

        async () =>
          JSON.stringify(invalidSectionPageResponse),
      ),

    /does not match the required page-aware structure/,
  );

  console.log("PASS: Reject invalid section page assignment");

  // TEST SUMMARY

  console.log(
    "\n========== TEST SUMMARY ==========",
  );

  console.log(
    "All flyer content generation tests passed!",
  );
}

// ======================================================
// 5. EXECUTE TESTS
// ======================================================

runTests().catch((error) => {
  console.error(
    "\nFLYER CONTENT GENERATION TEST FAILED:",
  );

  console.error(error);

  process.exitCode = 1;
});