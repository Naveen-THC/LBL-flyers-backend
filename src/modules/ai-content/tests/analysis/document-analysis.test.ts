
import {
  validateDocumentAnalysis,
} from "../../schemas/document-analysis.schema";

const validAnalysis = {
  productInformation: {
    productName: "Sample Product",
    dosageForm: "Tablet",
  },

  extractedFacts: [
    {
      field: "productName",
      value: "Sample Product",
      sourceDocument: "product-information.pdf",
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
      documentName: "product-information.pdf",
      pageNumber: 1,
      supportingText: "Sample Product tablets",
      extractionMethod: "text",
      confidence: 95,
    },
  ],

  reviewRequired: true,
};

function runTest(
  testName: string,
  testFunction: () => void,
) {
  try {
    testFunction();
    console.log(`PASS: ${testName}`);
  } catch (error) {
    console.error(`FAIL: ${testName}`);

    if (error instanceof Error) {
      console.error(error.message);
    }
  }
}

// Test 1: Valid analysis
runTest("Accept valid document analysis", () => {
  const result = validateDocumentAnalysis(validAnalysis);

  if (!result.reviewRequired) {
    throw new Error("Human review must be required.");
  }
});

// Test 2: Missing required field
runTest("Reject missing required fields", () => {
  const invalidAnalysis = {
    ...validAnalysis,
    extractedFacts: undefined,
  };

  let rejected = false;

  try {
    validateDocumentAnalysis(invalidAnalysis);
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Schema accepted missing required fields.");
  }
});

// Test 3: Invalid extraction method
runTest("Reject invalid extraction method", () => {
  const invalidAnalysis = {
    ...validAnalysis,
    extractedFacts: [
      {
        ...validAnalysis.extractedFacts[0],
        extractionMethod: "manual",
      },
    ],
  };

  let rejected = false;

  try {
    validateDocumentAnalysis(invalidAnalysis);
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Schema accepted an invalid extraction method.");
  }
});

// Test 4: Reject reviewRequired false
runTest("Reject analysis without mandatory human review", () => {
  const invalidAnalysis = {
    ...validAnalysis,
    reviewRequired: false,
  };

  let rejected = false;

  try {
    validateDocumentAnalysis(invalidAnalysis);
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Schema accepted reviewRequired: false.");
  }
});

console.log("\nDocument analysis schema tests completed.");
