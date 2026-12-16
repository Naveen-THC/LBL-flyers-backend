
import type {
  CreateLblInput,
  UpdateLblInput,
} from "../schemas/create-lbl.schema";

import {
  createLblRecord,
  getLblRecord,
  getAllLblRecords,
  updateLblRecord,
  deleteLblRecord,
} from "../repositories/lbl.repository";

import {
  saveLblDocument,
  deleteLblDocument,
} from "../repositories/lbl-document.repository";

import { AppError } from "../../../shared/errors";

export const createLblProject = async (
  input: CreateLblInput,
  files: Express.Multer.File[] = []
) => {
  // First, create the project in Firestore.
  const project = await createLblRecord(input);

  const uploadedDocuments = [];

  try {
    // Upload each selected file to Firebase Storage.
    // Its metadata is saved in the Firestore subcollection.
    for (const file of files) {
      const document = await saveLblDocument(project.id, file);

      if (!document) {
        throw new AppError(
          "LBL project not found while uploading documents",
          404
        );
      }

      uploadedDocuments.push(document);
    }

    return {
      project,
      documents: uploadedDocuments,
    };
  } catch (error) {
    // If any upload fails, try to remove previously uploaded documents.
    for (const document of uploadedDocuments) {
      try {
        await deleteLblDocument(project.id, document.id);
      } catch {
        // Preserve the original upload error.
      }
    }

    // Try to remove the newly created project.
    try {
      await deleteLblRecord(project.id);
    } catch {
      // Preserve the original upload error.
    }

    throw error;
  }
};

export const getLblProject = async (projectId: string) => {
  return getLblRecord(projectId);
};

export const getAllLblProjects = async () => {
  return getAllLblRecords();
};

export const updateLblProject = async (
  projectId: string,
  input: UpdateLblInput
) => {
  return updateLblRecord(projectId, input);
};

export const deleteLblProject = async (projectId: string) => {
  return deleteLblRecord(projectId);
};
