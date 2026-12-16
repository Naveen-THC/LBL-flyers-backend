import { createHash } from "node:crypto";

import { db } from "../../../config/firebase";

import {
  validateAIUsageRecord,
  type AIUsageRecord,
} from "../schemas/ai-usage.schema";

// ======================================================
// 1. FIRESTORE COLLECTION
// ======================================================

const AI_USAGE_COLLECTION = "ai_usage";

// ======================================================
// 2. GENERATE SAFE RECORD ID
// ======================================================

function getUsageDocumentId(
  record: AIUsageRecord,
): string {
  const identity = record.providerRequestId
    ? `${record.provider}:${record.providerRequestId}`
    : record.usageId;

  return createHash("sha256")
    .update(identity)
    .digest("hex");
}

// ======================================================
// 3. SAVE AI USAGE RECORD
// ======================================================

export async function saveAIUsageRecord(
  input: AIUsageRecord,
): Promise<{
  id: string;
  created: boolean;
}> {
  const record = validateAIUsageRecord(input);

  const documentId = getUsageDocumentId(record);

  const documentRef = db
    .collection(AI_USAGE_COLLECTION)
    .doc(documentId);

  return db.runTransaction(async (transaction) => {
    const existingRecord =
      await transaction.get(documentRef);

    if (existingRecord.exists) {
      return {
        id: documentId,
        created: false,
      };
    }

    transaction.create(documentRef, record);

    return {
      id: documentId,
      created: true,
    };
  });
}