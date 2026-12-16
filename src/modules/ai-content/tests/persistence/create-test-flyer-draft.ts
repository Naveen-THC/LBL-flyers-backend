import assert from "node:assert/strict";

import { db } from "../../../../config/firebase";

import {
  getLblRecord,
} from "../../../lbl/repositories/lbl.repository";

import {
  createGeneratedFlyerDraft,
  getGeneratedFlyerDrafts,
  getGeneratedFlyerDraft,
} from "../../repositories/generated-flyer-draft.repository";

import {
  validateFlyerContent,
} from "../../schemas/flyer-content.schema";

import {
  validateDocumentAnalysis,
} from "../../schemas/document-analysis.schema";

async function runTest() {
  console.log(
    "\n========== TEST FLYER DRAFT CREATION ==========\n",
  );

  // 1. Read project ID from terminal arguments.

  const projectId = process.argv[2]?.trim();

  if (!projectId || projectId.includes("/")) {
    throw new Error("Please provide a valid project ID.");
  }

  // 2. Retrieve the existing project.

  const project = await getLblRecord(projectId);

  assert.ok(project, "Project not found.");

  // Protect existing real projects from test data.

  assert.ok(
    project.productName.startsWith("DemoCare"),
    "This script must only be used with the DemoCare test project.",
  );

  console.log("PASS: Test project found");
  console.log("Product:", project.productName);

  // 3. Prevent unnecessary duplicate drafts.

  const existingDrafts =
    await getGeneratedFlyerDrafts(projectId);

  assert.ok(existingDrafts);

  if (existingDrafts.length > 0) {
    console.log("Draft already exists. No new draft created.");
    console.log(
      "Existing draft ID:",
      existingDrafts[0]?.id,
    );

    return;
  }

  console.log("PASS: No existing drafts");

  // 4. Prepare fictional test analysis.

  const analysis = validateDocumentAnalysis({
    productInformation: {
      productName: project.productName,
      companyName: project.companyName,
      therapeuticArea: project.therapeuticArea,
      purpose: "Backend testing only",
    },

    extractedFacts: [],

    missingInformation: [
      "Verified clinical information",
    ],

    conflicts: [],

    uncertainInformation: [],

    sourceReferences: [],

    reviewRequired: true,
  });

  console.log("PASS: Test document analysis validated");

  // 5. Prepare fictional flyer content.

  const flyerContent = validateFlyerContent({
    productName: project.productName,

    headline: "DemoCare Product Overview",

    subheadline:
      "Demonstration flyer for backend testing",

    pageSettings: project.pageSettings,

    sections: [
      {
        sectionType: "product_overview",

        heading: "Product Overview",

        content: project.productDescription,

        pageNumber: 1,

        sourceReferences: [
          {
            sourceType: "project_information",
            sourceDocument: null,
            pageNumber: null,
            supportingText: project.productDescription,
          },
        ],
      },

      {
        sectionType: "other",

        heading: "Company Information",

        content:
          `Company name: ${project.companyName}`,

        pageNumber: 2,

        sourceReferences: [
          {
            sourceType: "project_information",
            sourceDocument: null,
            pageNumber: null,
            supportingText: project.companyName,
          },
        ],
      },
    ],

    contentFit: {
      requestedPageCount:
        project.pageSettings.pageCount,

      suggestedAdditionalPages: null,

      overflowDetected: false,

      omittedContent: [],

      compressionApplied: false,
    },

    disclaimer:
      "Fictional test content. Not intended for clinical use or publication.",

    reviewRequired: true,

    status: "draft",
  });

  console.log("PASS: Flyer content validated");

  // 6. Save draft using the existing repository.

  const draft = await createGeneratedFlyerDraft({
    projectId,
    flyerContent,
    analysis,

    // No reference document processing in this fixture.
    documents: [],
  });

  assert.ok(draft, "Draft creation failed.");

  console.log("PASS: Flyer draft saved successfully");

  // 7. Retrieve and verify saved draft.

  const savedDraft = await getGeneratedFlyerDraft(
    projectId,
    draft.id,
  );

  assert.ok(savedDraft);

  assert.equal(savedDraft.id, draft.id);
  assert.equal(savedDraft.projectId, projectId);
  assert.equal(savedDraft.status, "draft");
  assert.equal(savedDraft.reviewRequired, true);

  assert.deepEqual(
    savedDraft.flyerContent,
    flyerContent,
  );

  console.log("PASS: Saved draft verified");

  // 8. Verify initial version.

  const versionsSnapshot = await db
    .collection("lbl_projects")
    .doc(projectId)
    .collection("generated_flyer_drafts")
    .doc(draft.id)
    .collection("versions")
    .get();

  assert.equal(versionsSnapshot.size, 1);

  const initialVersion =
    versionsSnapshot.docs[0]?.data();

  assert.ok(initialVersion);

  assert.equal(initialVersion.versionNumber, 1);
  assert.equal(initialVersion.reviewRequired, true);

  assert.deepEqual(
    initialVersion.flyerContent,
    flyerContent,
  );

  console.log("PASS: Initial content version verified");

  // 9. Final summary.

  console.log(
    "\n========== TEST SUMMARY ==========\n",
  );

  console.log("Project ID:", projectId);
  console.log("Draft ID:", draft.id);
  console.log("Product:", flyerContent.productName);
  console.log(
    "Page count:",
    flyerContent.pageSettings.pageCount,
  );
  console.log("Status:", draft.status);
  console.log("Review required:", draft.reviewRequired);
  console.log("Initial version: 1");
  console.log("OpenAI tokens consumed: 0");

  console.log(
    "\nAll test flyer draft creation checks passed!",
  );
}

runTest().catch((error: unknown) => {
  console.error("\nTEST FAILED:", error);

  process.exitCode = 1;
});