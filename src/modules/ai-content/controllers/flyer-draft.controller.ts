
import type { Request, Response } from "express";

import {
  listProjectFlyerDrafts,
  getProjectFlyerDraft,
  editProjectFlyerDraft,
  removeProjectFlyerDraft,
} from "../services/generated-flyer-draft.service";

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

export const getProjectFlyerDraftsController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const projectId = getParam(req.params.projectId);

  const drafts = await listProjectFlyerDrafts(projectId);

  res.status(200).json({
    success: true,
    message: "Generated flyer drafts retrieved successfully.",
    data: drafts,
  });
};

export const getProjectFlyerDraftController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);

  const draft = await getProjectFlyerDraft(
    projectId,
    draftId,
  );

  res.status(200).json({
    success: true,
    message: "Generated flyer draft retrieved successfully.",
    data: draft,
  });
};

export const updateProjectFlyerDraftController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);

  const draft = await editProjectFlyerDraft(
    projectId,
    draftId,
    req.body,
  );

  res.status(200).json({
    success: true,
    message: "Generated flyer draft updated successfully.",
    data: draft,
  });
};

export const deleteProjectFlyerDraftController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const projectId = getParam(req.params.projectId);
  const draftId = getParam(req.params.draftId);

  await removeProjectFlyerDraft(projectId, draftId);

  res.status(200).json({
    success: true,
    message: "Generated flyer draft deleted successfully.",
  });
};
