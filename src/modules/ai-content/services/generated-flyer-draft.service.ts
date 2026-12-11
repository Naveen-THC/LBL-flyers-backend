
import { AppError } from "../../../shared/errors";

import {
  getLblRecord,
} from "../../lbl/repositories/lbl.repository";

import {
  validateFlyerContent,
  type FlyerContent,
} from "../schemas/flyer-content.schema";

import type {
  UpdateFlyerDraftInput,
} from "../schemas/flyer-draft.schema";

import {
  createGeneratedFlyerDraft as createDraftRecord,
  getGeneratedFlyerDrafts as getDraftRecords,
  getGeneratedFlyerDraft as getDraftRecord,
  updateGeneratedFlyerDraft as updateDraftRecord,
  deleteGeneratedFlyerDraft as deleteDraftRecord,
} from "../repositories/generated-flyer-draft.repository";

import type {
  CreateGeneratedFlyerDraftInput,
} from "../repositories/generated-flyer-draft.repository";

import {
  getGeneratedFlyerDraftVersions,
  getGeneratedFlyerDraftVersion,
} from "../repositories/generated-flyer-draft-version.repository";

import {
  deleteAllGeneratedFlyerAssets,
} from "../repositories/generated-flyer-asset.repository";

async function ensureProjectExists(projectId: string): Promise<void> {
  if (!projectId?.trim()) {
    throw new AppError("Project ID is required.", 400);
  }

  const project = await getLblRecord(projectId);

  if (!project) {
    throw new AppError("LBL project not found.", 404);
  }
}


export async function saveGeneratedFlyerDraft(
  input: CreateGeneratedFlyerDraftInput,
) {
  await ensureProjectExists(input.projectId);

  const draft = await createDraftRecord(input);

  if (!draft) {
    throw new AppError("LBL project not found.", 404);
  }

  // Draft and Version 1 are created atomically in the repository.
  return draft;
}


export async function listProjectFlyerDrafts(
  projectId: string,
) {
  await ensureProjectExists(projectId);

  const drafts = await getDraftRecords(projectId);

  return drafts ?? [];
}

export async function getProjectFlyerDraft(
  projectId: string,
  draftId: string,
) {
  await ensureProjectExists(projectId);

  const draft = await getDraftRecord(projectId, draftId);

  if (!draft) {
    throw new AppError("Generated flyer draft not found.", 404);
  }

  return draft;
}



export async function editProjectFlyerDraft(
  projectId: string,
  draftId: string,
  updates: UpdateFlyerDraftInput,
) {
  const existingDraft = await getProjectFlyerDraft(
    projectId,
    draftId,
  );

  // Validate the new content before updating Firestore.
  const updatedContent = validateFlyerContent({
    ...existingDraft.flyerContent,
    ...updates,
    reviewRequired: true,
    status: "draft",
  });

  // The repository now saves the old version and updates
  // the current draft inside one Firestore transaction.
  const updatedDraft = await updateDraftRecord(
    projectId,
    draftId,
    updatedContent,
  );

  if (!updatedDraft) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  return updatedDraft;
}



export async function removeProjectFlyerDraft(
  projectId: string,
  draftId: string,
): Promise<void> {
  await getProjectFlyerDraft(projectId, draftId);

  // Delete uploaded image files from Firebase Storage first.
  await deleteAllGeneratedFlyerAssets(projectId, draftId);

  // Delete the draft and its Firestore subcollections,
  // including asset metadata and version history.
  const deleted = await deleteDraftRecord(projectId, draftId);

  if (!deleted) {
    throw new AppError("Generated flyer draft not found.", 404);
  }
}


export async function listProjectFlyerDraftVersions(
  projectId: string,
  draftId: string,
) {
  // Verify that the parent draft exists.
  await getProjectFlyerDraft(projectId, draftId);

  return getGeneratedFlyerDraftVersions(
    projectId,
    draftId,
  );
}

export async function getProjectFlyerDraftVersion(
  projectId: string,
  draftId: string,
  versionId: string,
) {
  // Verify that the parent draft exists.
  await getProjectFlyerDraft(projectId, draftId);

  return getGeneratedFlyerDraftVersion(
    projectId,
    draftId,
    versionId,
  );
}

export async function restoreProjectFlyerDraftVersion(
  projectId: string,
  draftId: string,
  versionId: string,
) {
  // Verify the parent draft.
  await getProjectFlyerDraft(projectId, draftId);

  // Retrieve the requested version.
  const version = await getGeneratedFlyerDraftVersion(
    projectId,
    draftId,
    versionId,
  );

  // Preserve the current draft and restore the old content.
  return editProjectFlyerDraft(
    projectId,
    draftId,
    {
      ...version.flyerContent,
    },
  );
}
