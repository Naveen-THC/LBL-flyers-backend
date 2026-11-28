
import type { Request, Response } from "express";
import { AppError } from "../../../shared/errors";

import {
  saveLblDocument,
  getLblDocuments,
  getLblDocument,
  deleteLblDocument,
} from "../repositories/lbl-document.repository";

import { storage } from "../../../config/firebase";

const getParam = (value: string | string[]) =>
  Array.isArray(value) ? value[0] : value;

// Upload reference documents.
export const uploadLblDocumentsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const projectId = getParam(req.params.projectId);
  const files = req.files as Express.Multer.File[] | undefined;

  if (!files?.length) {
    throw new AppError("Please select at least one file", 400);
  }

  const uploaded = [];

  for (const file of files) {
    const result = await saveLblDocument(projectId, file);

    if (!result) {
      throw new AppError("LBL project not found", 404);
    }

    uploaded.push(result);
  }

  res.status(201).json({
    success: true,
    message: "Reference documents uploaded successfully",
    data: uploaded,
  });
};

// Get all reference documents.
export const getLblDocumentsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const documents = await getLblDocuments(
    getParam(req.params.projectId)
  );

  if (!documents) {
    throw new AppError("LBL project not found", 404);
  }

  res.status(200).json({
    success: true,
    count: documents.length,
    data: documents,
  });
};

// Download a reference document from Firebase Storage.
export const downloadLblDocumentController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const document = await getLblDocument(
    getParam(req.params.projectId),
    getParam(req.params.documentId)
  );

  if (!document) {
    throw new AppError("Document not found", 404);
  }

  if (!document.storagePath) {
    throw new AppError("Document storage path not found", 404);
  }

  res.setHeader("Content-Type", document.fileType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename*=UTF-8''${encodeURIComponent(document.fileName)}`
  );

  const downloadStream = storage
    .file(document.storagePath)
    .createReadStream();

  downloadStream.on("error", () => {
    if (!res.headersSent) {
      res.status(404).json({
        success: false,
        message: "File could not be found in Firebase Storage",
      });
    } else {
      res.destroy();
    }
  });

  downloadStream.pipe(res);
};

// Delete a reference document.
export const deleteLblDocumentController = async (
  req: Request,
  res: Response
): Promise<void> => {
  const deleted = await deleteLblDocument(
    getParam(req.params.projectId),
    getParam(req.params.documentId)
  );

  if (!deleted) {
    throw new AppError("Document not found", 404);
  }

  res.status(200).json({
    success: true,
    message: "Reference document deleted successfully",
  });
};
