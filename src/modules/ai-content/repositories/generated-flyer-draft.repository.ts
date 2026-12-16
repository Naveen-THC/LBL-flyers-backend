
import { db } from "../../../config/firebase";
import { AppError } from "../../../shared/errors";

import type { FlyerContent } from "../schemas/flyer-content.schema";
import type { DocumentAnalysis } from "../schemas/document-analysis.schema";
import type { ProcessedDocument } from "../services/pipeline/document-processing.service";

const projectsCollection = db.collection("lbl_projects");

const DRAFTS_COLLECTION = "generated_flyer_drafts";
const MAX_DOCUMENT_SIZE_BYTES = 900 * 1024;

export interface GeneratedFlyerDraftRecord {
  id: string;
  projectId: string;
  flyerContent: FlyerContent;
  analysis: DocumentAnalysis;
  documents: ProcessedDocument[];
  status: "draft";
  reviewRequired: true;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGeneratedFlyerDraftInput {
  projectId: string;
  flyerContent: FlyerContent;
  analysis: DocumentAnalysis;
  documents: ProcessedDocument[];
}

function getDraftCollection(projectId: string) {
  return projectsCollection
    .doc(projectId)
    .collection(DRAFTS_COLLECTION);
}


export async function createGeneratedFlyerDraft(
  input: CreateGeneratedFlyerDraftInput,
): Promise<GeneratedFlyerDraftRecord | null> {
  const projectRef = projectsCollection.doc(input.projectId);
  const draftRef = getDraftCollection(input.projectId).doc();
  const versionRef = draftRef.collection("versions").doc();

  const now = new Date().toISOString();

  const draft: GeneratedFlyerDraftRecord = {
    id: draftRef.id,
    projectId: input.projectId,
    flyerContent: input.flyerContent,
    analysis: input.analysis,
    documents: input.documents,
    status: "draft",
    reviewRequired: true,
    createdAt: now,
    updatedAt: now,
  };

  const initialVersion = {
    id: versionRef.id,
    projectId: input.projectId,
    draftId: draftRef.id,
    versionNumber: 1,
    flyerContent: input.flyerContent,
    status: "draft" as const,
    reviewRequired: true as const,
    createdAt: now,
  };

  const draftSize = Buffer.byteLength(
    JSON.stringify(draft),
    "utf8",
  );

  const versionSize = Buffer.byteLength(
    JSON.stringify(initialVersion),
    "utf8",
  );

  if (draftSize > MAX_DOCUMENT_SIZE_BYTES) {
    throw new AppError(
      "Generated draft is too large to store in Firestore.",
      413,
    );
  }

  if (versionSize > MAX_DOCUMENT_SIZE_BYTES) {
    throw new AppError(
      "Initial draft version is too large to store in Firestore.",
      413,
    );
  }

  return db.runTransaction(async (transaction) => {
    const projectSnapshot = await transaction.get(projectRef);

    if (!projectSnapshot.exists) {
      return null;
    }

    // Save the draft and Version 1 together.
    transaction.create(draftRef, draft);
    transaction.create(versionRef, initialVersion);

    return draft;
  });
}

export async function getGeneratedFlyerDrafts(
  projectId: string,
): Promise<GeneratedFlyerDraftRecord[] | null> {
  const projectSnapshot = await projectsCollection
    .doc(projectId)
    .get();

  if (!projectSnapshot.exists) {
    return null;
  }

  const snapshot = await getDraftCollection(projectId)
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) => ({
    ...document.data(),
    id: document.id,
  })) as GeneratedFlyerDraftRecord[];
}

export async function getGeneratedFlyerDraft(
  projectId: string,
  draftId: string,
): Promise<GeneratedFlyerDraftRecord | null> {
  const projectSnapshot = await projectsCollection
    .doc(projectId)
    .get();

  if (!projectSnapshot.exists) {
    return null;
  }

  const snapshot = await getDraftCollection(projectId)
    .doc(draftId)
    .get();

  if (!snapshot.exists) {
    return null;
  }

  return {
    ...snapshot.data(),
    id: snapshot.id,
  } as GeneratedFlyerDraftRecord;
}


export async function updateGeneratedFlyerDraft(
  projectId: string,
  draftId: string,
  flyerContent: FlyerContent,
): Promise<GeneratedFlyerDraftRecord | null> {
  const draftRef = getDraftCollection(projectId).doc(draftId);
  const versionsCollection = draftRef.collection("versions");

  const versionRef = versionsCollection.doc();

  return db.runTransaction(async (transaction) => {
    // Read the current draft.
    const draftSnapshot = await transaction.get(draftRef);

    if (!draftSnapshot.exists) {
      return null;
    }

    const existingDraft = draftSnapshot.data() as GeneratedFlyerDraftRecord;

    // Find the latest saved version.
    const latestSnapshot = await transaction.get(
      versionsCollection
        .orderBy("versionNumber", "desc")
        .limit(1),
    );

    const latestVersion = latestSnapshot.empty
      ? 0
      : Number(
          latestSnapshot.docs[0].data().versionNumber ?? 0,
        );

    const now = new Date().toISOString();

    // Preserve the current content before updating it.
    const version = {
      id: versionRef.id,
      projectId,
      draftId,
      versionNumber: latestVersion + 1,
      flyerContent: existingDraft.flyerContent,
      status: "draft" as const,
      reviewRequired: true as const,
      createdAt: now,
    };

    if (
      Buffer.byteLength(JSON.stringify(version), "utf8") >
      MAX_DOCUMENT_SIZE_BYTES
    ) {
      throw new AppError(
        "Draft version is too large to save.",
        413,
      );
    }

    // Both writes commit together.
    transaction.create(versionRef, version);

    transaction.update(draftRef, {
      flyerContent,
      status: "draft",
      reviewRequired: true,
      updatedAt: now,
    });

    return {
      ...existingDraft,
      flyerContent,
      status: "draft",
      reviewRequired: true,
      updatedAt: now,
    };
  });
}



export async function deleteGeneratedFlyerDraft(
  projectId: string,
  draftId: string,
): Promise<boolean> {
  const projectRef = projectsCollection.doc(projectId);
  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) {
    return false;
  }

  const draftRef = getDraftCollection(projectId).doc(draftId);
  const draftSnapshot = await draftRef.get();

  if (!draftSnapshot.exists) {
    return false;
  }

  // Deletes the draft and all nested subcollections,
  // including its complete version history.
  await db.recursiveDelete(draftRef);

  return true;
}
