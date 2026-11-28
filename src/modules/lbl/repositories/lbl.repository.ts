
import { db } from "../../../config/firebase";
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

export const getLblRecord = async (projectId: string) => {
  const snapshot = await collection.doc(projectId).get();

  if (!snapshot.exists) {
    return null;
  }

  return {
    id: snapshot.id,
    ...snapshot.data(),
  };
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

  const snapshot = await projectRef.get();

  if (!snapshot.exists) {
    return false;
  }

  await projectRef.delete();

  return true;
};
