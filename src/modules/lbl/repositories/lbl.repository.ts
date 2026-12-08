
import { db, storage } from "../../../config/firebase";
import type {
  CreateLblInput,
  UpdateLblInput,
} from "../schemas/create-lbl.schema";

const collection = db.collection("lbl_projects");

export const createLblRecord = async (input: CreateLblInput) => {
  const projectRef = collection.doc();
  const now = new Date().toISOString();

  const project = {
    ...input,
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
  projectId: string,
): Promise<LblProjectRecord | null> => {
  const snapshot = await collection.doc(projectId).get();

  if (!snapshot.exists) {
    return null;
  }

  return {
    id: snapshot.id,
    ...snapshot.data(),
  } as LblProjectRecord;
};

export const getAllLblRecords = async () => {
  const snapshot = await collection
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) => ({
    id: document.id,
    ...document.data(),
  }));
};

export const updateLblRecord = async (
  projectId: string,
  input: UpdateLblInput
) => {
  const projectRef = collection.doc(projectId);
  const snapshot = await projectRef.get();

  if (!snapshot.exists) {
    return null;
  }

  await projectRef.update({
    ...input,
    updatedAt: new Date().toISOString(),
  });

  const updatedSnapshot = await projectRef.get();

  return {
    id: updatedSnapshot.id,
    ...updatedSnapshot.data(),
  };
};



export const deleteLblRecord = async (projectId: string) => {
  const projectRef = collection.doc(projectId);

  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) {
    return false;
  }

  // 1. Get all reference document metadata.
  const documentsSnapshot = await projectRef
    .collection("reference_documents")
    .get();

  // 2. Delete actual files from Firebase Storage.
  for (const document of documentsSnapshot.docs) {
    const documentData = document.data();

    if (documentData.storagePath) {
      await storage
        .file(documentData.storagePath)
        .delete({ ignoreNotFound: true });
    }
  }

  // 3. Delete Firestore document metadata.
  if (!documentsSnapshot.empty) {
    const batch = db.batch();

    documentsSnapshot.docs.forEach((document) => {
      batch.delete(document.ref);
    });

    await batch.commit();
  }

  // 4. Delete the main project record.
  await projectRef.delete();

  return true;
};

export type LblProjectRecord = {
  id: string;
  productName: string;
  companyName: string;
  therapeuticArea: string;
  targetAudience: string[];
  productDescription: string;
  status: string;
  referenceDocuments: string[];
  createdAt: string;
  updatedAt: string;
};