
import {
  getLblRecord,
  getLblDocuments,
  downloadLblDocumentBuffer,
} from "../../../lbl/repositories";

import type {
  DocumentProcessingInput,
} from "./document-processing.service";

// Supported document MIME types.
const PDF_MIME_TYPE = "application/pdf";

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Use a type alias for compatibility with Record<string, unknown>.
type LblProjectInformation = {
  productName: string;
  companyName: string;
  therapeuticArea: string;
  targetAudience: string[];
  productDescription: string;
};

function getSupportedFileType(
  mimeType: string,
): "pdf" | "docx" {
  if (mimeType === PDF_MIME_TYPE) {
    return "pdf";
  }

  if (mimeType === DOCX_MIME_TYPE) {
    return "docx";
  }

  throw new Error(`Unsupported document type: ${mimeType}`);
}

export async function loadLblProjectDocuments(
  projectId: string,
): Promise<DocumentProcessingInput> {
  // Step 1: Validate project ID.
  if (!projectId?.trim()) {
    throw new Error("Project ID is required.");
  }

  // Step 2: Retrieve the existing LBL project.
  const project = await getLblRecord(projectId);

  if (!project) {
    throw new Error("LBL project not found.");
  }

  // Step 3: Retrieve reference document metadata.
  const documents = await getLblDocuments(projectId);

  if (!documents || documents.length === 0) {
    throw new Error(
      "No reference documents found for this project.",
    );
  }

  // Step 4: Prepare product information.
  const projectInformation: LblProjectInformation = {
    productName: project.productName,
    companyName: project.companyName,
    therapeuticArea: project.therapeuticArea,
    targetAudience: project.targetAudience,
    productDescription: project.productDescription,
  };

  // Step 5: Download reference documents.
  const uploadedDocuments: DocumentProcessingInput["documents"] = [];

  for (const document of documents) {
    const fileType = getSupportedFileType(document.fileType);

    const downloadedDocument =
      await downloadLblDocumentBuffer(
        projectId,
        document.id,
      );

    if (!downloadedDocument) {
      throw new Error(
        `Unable to download document: ${document.fileName}`,
      );
    }

    if (!downloadedDocument.buffer?.length) {
      throw new Error(
        `Downloaded document is empty: ${document.fileName}`,
      );
    }

    uploadedDocuments.push({
      fileName: downloadedDocument.fileName,
      fileType,
      buffer: downloadedDocument.buffer,
    });
  }

  // Step 6: Return project information and documents.
  return {
    projectInformation,
    documents: uploadedDocuments,
  };
}
