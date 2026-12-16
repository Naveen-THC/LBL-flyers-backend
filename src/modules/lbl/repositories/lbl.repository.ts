
import { db, storage } from "../../../config/firebase";

import type {
  CreateLblInput,
  UpdateLblInput,
  PageSettings,
} from "../schemas/create-lbl.schema";

import {
  DEFAULT_PAGE_SETTINGS,
} from "../schemas/create-lbl.schema";

const collection = db.collection("lbl_projects");

export type LblProjectRecord = {
  id: string;
  productName: string;
  companyName: string;
  therapeuticArea: string;
  targetAudience: string[];
  productDescription: string;
  pageSettings: PageSettings;
  status: string;
  referenceDocuments: string[];
  createdAt: string;
  updatedAt: string;
};

export const createLblRecord = async (input: CreateLblInput) => {
  const projectRef = collection.doc();
  const now = new Date().toISOString();

  const project = {
    ...input,
    pageSettings: input.pageSettings ?? DEFAULT_PAGE_SETTINGS,
    status: "draft",
    referenceDocuments: [],
    createdAt: now,
    updatedAt: now,
  };

  await projectRef.set(project);

  return {
    id: projectRef.id,
    ...project,
  };
};

export const getLblRecord = async (
  projectId: string
): Promise<LblProjectRecord | null> => {
  const snapshot = await collection.doc(projectId).get();

  if (!snapshot.exists) {
    return null;
  }

  const data = snapshot.data()!;

  return {
    id: snapshot.id,
    ...data,
    pageSettings: data.pageSettings ?? DEFAULT_PAGE_SETTINGS,
  } as LblProjectRecord;
};

export const getAllLblRecords = async (): Promise<LblProjectRecord[]> => {
  const snapshot = await collection
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) => {
    const data = document.data();

    return {
      id: document.id,
      ...data,
      pageSettings: data.pageSettings ?? DEFAULT_PAGE_SETTINGS,
    } as LblProjectRecord;
  });
};

export const updateLblRecord = async (
  projectId: string,
  input: UpdateLblInput
): Promise<LblProjectRecord | null> => {
  const projectRef = collection.doc(projectId);
  const snapshot = await projectRef.get();

  if (!snapshot.exists) {
    return null;
  }

  await projectRef.update({
    ...input,
    updatedAt: new Date().toISOString(),
  });

  return getLblRecord(projectId);
};

export const deleteLblRecord = async (projectId: string) => {
  const projectRef = collection.doc(projectId);

  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) {
    return false;
  }

  // Delete reference document metadata and uploaded files.
  const documentsSnapshot = await projectRef
    .collection("reference_documents")
    .get();

  for (const document of documentsSnapshot.docs) {
    const documentData = document.data();

    if (documentData.storagePath) {
      await storage
        .file(documentData.storagePath)
        .delete({ ignoreNotFound: true });
    }
  }

  if (!documentsSnapshot.empty) {
    const batch = db.batch();

    documentsSnapshot.docs.forEach((document) => {
      batch.delete(document.ref);
    });

    await batch.commit();
  }

  await projectRef.delete();

  return true;
};
