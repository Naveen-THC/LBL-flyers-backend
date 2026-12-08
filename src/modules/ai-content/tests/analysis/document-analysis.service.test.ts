
import {
  analyzeDocuments,
} from "../../services/analysis/document-analysis.service";

const mockAnalysis = {
  productInformation: {
    productName: "Sample Product",
  },

  extractedFacts: [
    {
      field: "productName",
      value: "Sample Product",
      sourceDocument: "product-info.pdf",
      pageNumber: 1,
      supportingText: "Sample Product tablets",
      extractionMethod: "text",
      confidence: 95,
      status: "supported",
    },
  ],

  missingInformation: [],

  conflicts: [],

  uncertainInformation: [],

  sourceReferences: [
    {
      documentName: "product-info.pdf",
      pageNumber: 1,
      supportingText: "Sample Product tablets",
      extractionMethod: "text",
      confidence: 95,
    },
  ],

  reviewRequired: true,
};

async function runTest(
  name: string,
  test: () => Promise<void>,
) {
  try {
    await test();
    console.log(`PASS: ${name}`);
  } catch (error) {
    console.error(`FAIL: ${name}`);

    if (error instanceof Error) {
      console.error(error.message);
    }

    process.exitCode = 1;
  }
}

const input = {
  projectInformation: {
    projectName: "Test Project",
  },

  documents: [
    {
      fileName: "product-info.pdf",
      fileType: "pdf" as const,
      pages: [
        {
          pageNumber: 1,
          text: "Sample Product tablets",
          extractionMethod: "text" as const,
          confidence: null,
        },
      ],
    },
  ],
};

// Test 1: Mock AI response
runTest("Analyze documents using mock AI response", async () => {
  let mockWasCalled = false;

  const result = await analyzeDocuments(
    input,
    async (messages) => {
      mockWasCalled = true;

      if (messages.length !== 2) {
        throw new Error("Expected system and user messages.");
      }

      return JSON.stringify(mockAnalysis);
    },
  );

  if (!mockWasCalled) {
    throw new Error("Mock AI was not called.");
  }

  if (!result.reviewRequired) {
    throw new Error("Human review must be required.");
  }

  console.log("  Product:", result.productInformation.productName);
});

// Test 2: Empty AI response
runTest("Reject empty AI response", async () => {
  let rejected = false;

  try {
    await analyzeDocuments(input, async () => null);
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Empty response was accepted.");
  }
});

// Test 3: Invalid JSON
runTest("Reject invalid JSON response", async () => {
  let rejected = false;

  try {
    await analyzeDocuments(input, async () => "not valid JSON");
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Invalid JSON was accepted.");
  }
});

// Test 4: Invalid schema response
runTest("Reject invalid AI analysis data", async () => {
  let rejected = false;

  try {
    await analyzeDocuments(input, async () =>
      JSON.stringify({
        ...mockAnalysis,
        reviewRequired: false,
      }),
    );
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Invalid analysis data was accepted.");
  }
});

// Test 5: No documents
runTest("Reject input without documents", async () => {
  let rejected = false;

  try {
    await analyzeDocuments(
      {
        projectInformation: {},
        documents: [],
      },
      async () => JSON.stringify(mockAnalysis),
    );
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Empty document list was accepted.");
  }
});
