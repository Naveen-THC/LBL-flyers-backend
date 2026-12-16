import assert from "node:assert/strict";

import { db } from "../../../config/firebase";

import {
  createAIUsageId,
  extractOpenAITokenUsage,
  trackAIUsage,
  type TrackAIUsageInput,
} from "../services/ai-usage.service";

async function runTest() {
  console.log(
    "\n========== AI USAGE TRACKING TEST ==========\n",
  );

  // Test 1: Normalize valid token usage.

  const usage = extractOpenAITokenUsage({
    prompt_tokens: 100,
    completion_tokens: 50,
    total_tokens: 150,
    prompt_tokens_details: {
      cached_tokens: 20,
    },
  });

  assert.deepEqual(usage, {
    inputTokens: 100,
    outputTokens: 50,
    totalTokens: 150,
    cachedInputTokens: 20,
  });

  console.log("PASS: Valid token usage normalized");

  // Test 2: Missing usage.

  assert.equal(extractOpenAITokenUsage(null), null);

  console.log("PASS: Missing usage handled");

  // Test 3: Invalid token values.

  const invalidUsage = extractOpenAITokenUsage({
    prompt_tokens: -100,
    completion_tokens: 2.5,
    total_tokens: NaN,
  });

  assert.deepEqual(invalidUsage, {
    inputTokens: null,
    outputTokens: null,
    cachedInputTokens: null,
    totalTokens: null,
  });

  console.log("PASS: Invalid token values handled");

  const usageId = createAIUsageId();

  const input: TrackAIUsageInput = {
    usageId,
    providerRequestId: `test-${usageId}`,
    operation: "flyer_design_generation",
    provider: "mock-test",
    model: "mock-model",
    status: "success",
    usage,
    startedAt: new Date(Date.now() - 1000),
    completedAt: new Date(),
  };

  let documentId: string | undefined;

  try {
    // Test 4: Save usage record.

    const result = await trackAIUsage(input);

    documentId = result.id;

    assert.equal(result.created, true);

    console.log("PASS: Usage record saved");

    // Test 5: Verify stored data.

    const snapshot = await db
      .collection("ai_usage")
      .doc(documentId)
      .get();

    assert.equal(snapshot.exists, true);

    const record = snapshot.data();

    assert.equal(record?.usage.totalTokens, 150);
    assert.equal(record?.provider, "mock-test");
    assert.equal(record?.status, "success");

    console.log("PASS: Stored usage data verified");

    // Test 6: Prevent duplicate usage records.

    const duplicate = await trackAIUsage(input);

    assert.equal(duplicate.created, false);
    assert.equal(duplicate.id, documentId);

    console.log("PASS: Duplicate usage prevented");

    // Test 7: Reject invalid usage.

    await assert.rejects(() =>
      trackAIUsage({
        ...input,
        usage: {
          inputTokens: -10,
          outputTokens: 50,
          cachedInputTokens: null,
          totalTokens: 40,
        },
      }),
    );

    console.log("PASS: Invalid usage record rejected");
  } finally {
    // Remove only the record created by this test.

    if (documentId) {
      await db
        .collection("ai_usage")
        .doc(documentId)
        .delete();

      console.log("PASS: Temporary test record cleaned up");
    }
  }

  console.log("\n========== TEST SUMMARY ==========");
  console.log("All AI usage tracking tests passed!");
  console.log("Actual OpenAI tokens consumed: 0");
}

runTest().catch((error: unknown) => {
  console.error("TEST FAILED:", error);
  process.exitCode = 1;
});