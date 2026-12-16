import {
  randomUUID,
  createHash,
} from "node:crypto";

import { storage } from "../../../config/firebase";

import { AppError } from "../../../shared/errors";

import {
  getSavedFlyerDesignDetails,
} from "../../templates/services/flyer-design-storage.service";

import {
  exportFlyer,
} from "./flyer-render.service";

import {
  saveFlyerExportRecord,
  getFlyerExportRecord,
  listFlyerExportRecords,
  deleteFlyerExportRecord,
} from "../repositories/flyer-export.repository";

import {
  savedFlyerExportSchema,
  type SavedFlyerExport,
} from "../schemas/saved-flyer-export.schema";

import type {
  FlyerExportInput,
} from "../types/flyer-export.types";

const MAX_EXPORT_BYTES = 50 * 1024 * 1024;

function createContentHash(buffer: Buffer): string {
  return createHash("sha256")
    .update(buffer)
    .digest("hex");
}

function createStoragePath(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
  fileName: string,
): string {
  return [
    "flyer-exports",
    projectId,
    draftId,
    designId,
    exportId,
    fileName,
  ].join("/");
}

function assertStoragePath(
  record: SavedFlyerExport,
): void {
  const expectedPath = createStoragePath(
    record.projectId,
    record.draftId,
    record.designId,
    record.exportId,
    record.fileName,
  );

  if (record.storagePath !== expectedPath) {
    throw new AppError(
      "Invalid export storage path.",
      500,
    );
  }
}

// ======================================================
// 1. GENERATE AND SAVE EXPORT
// ======================================================

export async function generateAndSaveFlyerExport(
  input: FlyerExportInput,
): Promise<SavedFlyerExport> {
  const result = await exportFlyer(input);

  if (result.buffer.length > MAX_EXPORT_BYTES) {
    throw new AppError(
      "Generated export exceeds the maximum file size.",
      413,
    );
  }

  const details = await getSavedFlyerDesignDetails(
    input.projectId,
    input.draftId,
    input.designId,
  );

  if (details.isStale) {
    throw new AppError(
      "Cannot save an export from an outdated design.",
      409,
    );
  }

  const exportId = randomUUID();

  const storagePath = createStoragePath(
    input.projectId,
    input.draftId,
    input.designId,
    exportId,
    result.fileName,
  );

  const record = savedFlyerExportSchema.parse({
    schemaVersion: 1,

    exportId,

    projectId: input.projectId,

    draftId: input.draftId,

    designId: input.designId,

    format: result.format,

    fileName: result.fileName,

    mimeType: result.mimeType,

    storagePath,

    fileSize: result.buffer.length,

    contentHash: createContentHash(result.buffer),

    sourceFingerprint:
      details.design.sourceFingerprint,

    sourceDraftUpdatedAt:
      details.design.sourceDraftUpdatedAt,

    pageCount: result.pageCount,

    pageNumber: result.pageNumber,

    status: "draft",

    reviewRequired: true,

    createdAt: new Date().toISOString(),
  });

  const file = storage.file(storagePath);

  await file.save(result.buffer, {
    resumable: false,

    metadata: {
      contentType: result.mimeType,

      cacheControl: "private, no-store",

      metadata: {
        projectId: input.projectId,

        draftId: input.draftId,

        designId: input.designId,

        exportId,

        reviewRequired: "true",

        contentHash: record.contentHash,
      },
    },
  });

  try {
    const latestDetails =
      await getSavedFlyerDesignDetails(
        input.projectId,
        input.draftId,
        input.designId,
      );

    if (latestDetails.isStale) {
      throw new AppError(
        "Design changed during export storage.",
        409,
      );
    }

    return await saveFlyerExportRecord(record);
  } catch (error) {
    try {
      await file.delete({
        ignoreNotFound: true,
      });
    } catch (cleanupError) {
      console.error(
        "Failed to clean up export file:",
        exportId,
        cleanupError,
      );
    }

    throw error;
  }
}

// ======================================================
// 2. GET EXPORT METADATA
// ======================================================

export async function getSavedFlyerExport(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
) {
  return getFlyerExportRecord(
    projectId,
    draftId,
    designId,
    exportId,
  );
}

// ======================================================
// 3. GET EXPORT HISTORY
// ======================================================

export async function getSavedFlyerExports(
  projectId: string,
  draftId: string,
  designId: string,
  limit = 20,
) {
  return listFlyerExportRecords(
    projectId,
    draftId,
    designId,
    limit,
  );
}

// ======================================================
// 4. DOWNLOAD SAVED EXPORT
// ======================================================

export async function downloadSavedFlyerExport(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
) {
  const record = await getFlyerExportRecord(
    projectId,
    draftId,
    designId,
    exportId,
  );

  assertStoragePath(record);

  const file = storage.file(record.storagePath);

  const [exists] = await file.exists();

  if (!exists) {
    throw new AppError(
      "The saved export file is missing.",
      404,
    );
  }

  const [metadata] = await file.getMetadata();

  const size = Number(metadata.size);

  if (
    !Number.isSafeInteger(size) ||
    size !== record.fileSize ||
    size > MAX_EXPORT_BYTES
  ) {
    throw new AppError(
      "Saved export file size validation failed.",
      500,
    );
  }

  const [buffer] = await file.download();

  if (
    buffer.length !== record.fileSize ||
    createContentHash(buffer) !== record.contentHash
  ) {
    throw new AppError(
      "Saved export file integrity validation failed.",
      500,
    );
  }

  return {
    record,
    buffer,
  };
}

// ======================================================
// 5. DELETE SAVED EXPORT
// ======================================================

export async function removeSavedFlyerExport(
  projectId: string,
  draftId: string,
  designId: string,
  exportId: string,
): Promise<void> {
  const record = await getFlyerExportRecord(
    projectId,
    draftId,
    designId,
    exportId,
  );

  assertStoragePath(record);

  await storage
    .file(record.storagePath)
    .delete({
      ignoreNotFound: true,
    });

  await deleteFlyerExportRecord(
    projectId,
    draftId,
    designId,
    exportId,
  );
}