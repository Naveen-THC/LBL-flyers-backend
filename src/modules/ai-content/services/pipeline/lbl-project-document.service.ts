import {
  getLblRecord,
  getLblDocuments,
  downloadLblDocumentBuffer,
} from "../../../lbl/repositories";

import type { DocumentProcessingInput } from "./document-processing.service";

import { AppError } from "../../../../shared/errors";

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

function getSupportedFileType(mimeType: string): "pdf" | "docx" {
  if (mimeType === PDF_MIME_TYPE) {
    return "pdf";
  }

  if (mimeType === DOCX_MIME_TYPE) {
    return "docx";
  }

  throw new AppError(`Unsupported document type: ${mimeType}`, 415);
}

export async function loadLblProjectDocuments(
  projectId: string,
): Promise<DocumentProcessingInput> {
  // Step 1: Validate project ID.
  if (!projectId?.trim()) {
    throw new AppError("Project ID is required.", 400);
  }

  const project = await getLblRecord(projectId);

  if (!project) {
    throw new AppError("LBL project not found.", 404);
  }

  const documents = await getLblDocuments(projectId);

  if (!documents || documents.length === 0) {
    throw new AppError("No reference documents found for this project.", 422);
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

    const downloadedDocument = await downloadLblDocumentBuffer(
      projectId,
      document.id,
    );

    if (!downloadedDocument) {
      throw new AppError(
        `Unable to download document: ${document.fileName}`,
        502,
      );
    }

    if (!downloadedDocument.buffer?.length) {
      throw new AppError(
        `Downloaded document is empty: ${document.fileName}`,
        422,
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
