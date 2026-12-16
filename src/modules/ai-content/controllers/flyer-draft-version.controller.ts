
import type { Request, Response } from "express";

import {
  getProjectFlyerDraftVersion,
  listProjectFlyerDraftVersions,
  restoreProjectFlyerDraftVersion,
} from "../services/generated-flyer-draft.service";

const getParam = (value: string | string[]): string =>
  Array.isArray(value) ? value[0] : value;

export async function listFlyerDraftVersionsController(
  req: Request,
  res: Response,
): Promise<void> {
  const versions = await listProjectFlyerDraftVersions(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
  );

  res.status(200).json({
    success: true,
    message: "Draft version history retrieved successfully.",
    data: versions,
  });
}

export async function getFlyerDraftVersionController(
  req: Request,
  res: Response,
): Promise<void> {
  const version = await getProjectFlyerDraftVersion(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.versionId),
  );

  res.status(200).json({
    success: true,
    message: "Draft version retrieved successfully.",
    data: version,
  });
}

export async function restoreFlyerDraftVersionController(
  req: Request,
  res: Response,
): Promise<void> {
  const draft = await restoreProjectFlyerDraftVersion(
    getParam(req.params.projectId),
    getParam(req.params.draftId),
    getParam(req.params.versionId),
  );

  res.status(200).json({
    success: true,
    message: "Draft version restored successfully.",
    data: draft,
  });
}
