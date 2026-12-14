import { AppError } from "../../../shared/errors";

import {
  getLblRecord,
} from "../../lbl/repositories/lbl.repository";

import {
  validateFlyerContent,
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
  removeAllFlyerAssets,
  ensureFlyerAssetsFitPageCount,
} from "../../flyer-assets/services/flyer-asset.service";

async function ensureProjectExists(
  projectId: string,
): Promise<void> {
  if (!projectId?.trim()) {
    throw new AppError("Project ID is required.", 400);
  }

  const project = await getLblRecord(projectId);

  if (!project) {
    throw new AppError("LBL project not found.", 404);
  }
}

// Create a generated flyer draft.
export async function saveGeneratedFlyerDraft(
  input: CreateGeneratedFlyerDraftInput,
) {
  await ensureProjectExists(input.projectId);

  const draft = await createDraftRecord(input);

  if (!draft) {
    throw new AppError("LBL project not found.", 404);
  }

  return draft;
}

// List all drafts.
export async function listProjectFlyerDrafts(
  projectId: string,
) {
  await ensureProjectExists(projectId);

  const drafts = await getDraftRecords(projectId);

  return drafts ?? [];
}

// Get one draft.
export async function getProjectFlyerDraft(
  projectId: string,
  draftId: string,
) {
  await ensureProjectExists(projectId);

  const draft = await getDraftRecord(
    projectId,
    draftId,
  );

  if (!draft) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }

  return draft;
}

// Edit a generated flyer draft.
export async function editProjectFlyerDraft(
  projectId: string,
  draftId: string,
  updates: UpdateFlyerDraftInput,
) {
  const existingDraft = await getProjectFlyerDraft(
    projectId,
    draftId,
  );

  const updatedContent = validateFlyerContent({
    ...existingDraft.flyerContent,
    ...updates,
    reviewRequired: true,
    status: "draft",
  });

  const previousPageCount =
    existingDraft.flyerContent.pageSettings.pageCount;

  const newPageCount =
    updatedContent.pageSettings.pageCount;

  if (newPageCount < previousPageCount) {
    await ensureFlyerAssetsFitPageCount(
      projectId,
      draftId,
      newPageCount,
    );
  }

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

// Delete a generated flyer draft.
export async function removeProjectFlyerDraft(
  projectId: string,
  draftId: string,
): Promise<void> {
  await getProjectFlyerDraft(projectId, draftId);

  // Delegate image cleanup to Flyer Assets.
  await removeAllFlyerAssets(projectId, draftId);

  const deleted = await deleteDraftRecord(
    projectId,
    draftId,
  );

  if (!deleted) {
    throw new AppError(
      "Generated flyer draft not found.",
      404,
    );
  }
}

// List draft versions.
export async function listProjectFlyerDraftVersions(
  projectId: string,
  draftId: string,
) {
  await getProjectFlyerDraft(projectId, draftId);

  return getGeneratedFlyerDraftVersions(
    projectId,
    draftId,
  );
}

// Get one draft version.
export async function getProjectFlyerDraftVersion(
  projectId: string,
  draftId: string,
  versionId: string,
) {
  await getProjectFlyerDraft(projectId, draftId);

  return getGeneratedFlyerDraftVersion(
    projectId,
    draftId,
    versionId,
  );
}

// Restore a previous draft version.
export async function restoreProjectFlyerDraftVersion(
  projectId: string,
  draftId: string,
  versionId: string,
) {
  await getProjectFlyerDraft(projectId, draftId);

  const version = await getGeneratedFlyerDraftVersion(
    projectId,
    draftId,
    versionId,
  );

  return editProjectFlyerDraft(
    projectId,
    draftId,
    {
      ...version.flyerContent,
    },
  );
}