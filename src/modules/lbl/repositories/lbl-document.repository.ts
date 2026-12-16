
import { randomUUID } from "node:crypto";

import { db, storage } from "../../../config/firebase";

const projectsCollection = db.collection("lbl_projects");

// Save the actual file in Firebase Storage and metadata in Firestore.
export const saveLblDocument = async (
  projectId: string,
  file: Express.Multer.File
) => {
  const projectRef = projectsCollection.doc(projectId);
  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) return null;

  const documentRef = projectRef
    .collection("reference_documents")
    .doc();

  // Generate a safe, unique Storage object path.
  const safeFileName = file.originalname.replace(
    /[^a-zA-Z0-9._-]/g,
    "_"
  );

  const storagePath =
    `lbl-projects/${projectId}/reference-documents/` +
    `${randomUUID()}-${safeFileName}`;

  const storageFile = storage.file(storagePath);

  // Upload the actual file to Firebase Storage.
  await storageFile.save(file.buffer, {
    metadata: {
      contentType: file.mimetype,
      metadata: {
        projectId,
        documentId: documentRef.id,
        originalFileName: file.originalname,
      },
    },
  });

  // Store only document metadata in Firestore.
  const documentData = {
    id: documentRef.id,
    fileName: file.originalname,
    fileType: file.mimetype,
    fileSize: file.size,
    storagePath,
    createdAt: new Date().toISOString(),
  };

  try {
    await documentRef.set(documentData);
  } catch (error) {
    // Clean up the Storage file if saving metadata fails.
    await storageFile.delete({ ignoreNotFound: true });
    throw error;
  }

  return {
    id: documentData.id,
    fileName: documentData.fileName,
    fileType: documentData.fileType,
    fileSize: documentData.fileSize,
    createdAt: documentData.createdAt,
    downloadUrl: `/api/v1/lbl-projects/${projectId}/documents/${documentRef.id}/download`,
  };
};

// Get all reference document metadata for a project.
export const getLblDocuments = async (projectId: string) => {
  const projectRef = projectsCollection.doc(projectId);
  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) return null;

  const snapshot = await projectRef
    .collection("reference_documents")
    .orderBy("createdAt", "desc")
    .get();

  return snapshot.docs.map((document) => {
    const data = document.data();

    return {
      id: data.id,
      fileName: data.fileName,
      fileType: data.fileType,
      fileSize: data.fileSize,
      createdAt: data.createdAt,
      downloadUrl: `/api/v1/lbl-projects/${projectId}/documents/${document.id}/download`,
    };
  });
};

// Get one document's metadata and Storage path.
export const getLblDocument = async (
  projectId: string,
  documentId: string
) => {
  const projectRef = projectsCollection.doc(projectId);
  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) return null;

  const documentRef = projectRef
    .collection("reference_documents")
    .doc(documentId);

  const snapshot = await documentRef.get();

  return snapshot.exists ? snapshot.data() : null;
};

// Delete the Storage file and its Firestore metadata.
export const deleteLblDocument = async (
  projectId: string,
  documentId: string
) => {
  const projectRef = projectsCollection.doc(projectId);
  const projectSnapshot = await projectRef.get();

  if (!projectSnapshot.exists) return false;

  const documentRef = projectRef
    .collection("reference_documents")
    .doc(documentId);

  const documentSnapshot = await documentRef.get();

  if (!documentSnapshot.exists) return false;

  const documentData = documentSnapshot.data();

  // Delete the actual file from Firebase Storage.
  if (documentData?.storagePath) {
    await storage
      .file(documentData.storagePath)
      .delete({ ignoreNotFound: true });
  }

  // Delete the metadata from Firestore.
  await documentRef.delete();

  return true;
};


/**
 * Download an existing LBL reference document as a Buffer.
 * Used by the AI Content processing pipeline.
 */
export const downloadLblDocumentBuffer = async (
  projectId: string,
  documentId: string,
): Promise<{
  fileName: string;
  fileType: string;
  buffer: Buffer;
} | null> => {
  const document = await getLblDocument(projectId, documentId);

  if (!document || !document.storagePath) {
    return null;
  }

  const [buffer] = await storage
    .file(document.storagePath)
    .download();

  return {
    fileName: document.fileName,
    fileType: document.fileType,
    buffer,
  };
};

