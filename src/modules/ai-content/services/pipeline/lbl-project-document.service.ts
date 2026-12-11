
import {
  getLblRecord,
  getLblDocuments,
  downloadLblDocumentBuffer,
} from "../../../lbl/repositories";

import type {
  DocumentProcessingInput,
  FlyerProjectPageSettings,
} from "./document-processing.service";

import { AppError } from "../../../../shared/errors";

const PDF_MIME_TYPE = "application/pdf";

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DEFAULT_PAGE_SETTINGS: FlyerProjectPageSettings = {
  pageCount: 2,
  pageFormat: "a4",
  orientation: "portrait",
};

type LblProjectInformation = {
  productName: string;
  companyName: string;
  therapeuticArea: string;
  targetAudience: string[];
  productDescription: string;
};

function getSupportedFileType(mimeType: string): "pdf" | "docx" {
  if (mimeType === PDF_MIME_TYPE) return "pdf";
  if (mimeType === DOCX_MIME_TYPE) return "docx";

  throw new AppError(`Unsupported document type: ${mimeType}`, 415);
}

function getPageSettings(
  settings: unknown,
): FlyerProjectPageSettings {
  if (!settings || typeof settings !== "object") {
    return DEFAULT_PAGE_SETTINGS;
  }

  const value = settings as Record<string, unknown>;

  const pageCount = value.pageCount;
  const pageFormat = value.pageFormat;
  const orientation = value.orientation;

  const validFormats = [
    "large_format",
    "presentation_folder",
    "a4",
    "us_letter",
    "a5",
    "half_page",
    "quarter_page",
    "postcard",
    "dl",
    "rackcard",
  ];

  if (
    typeof pageCount !== "number" ||
    !Number.isInteger(pageCount) ||
    pageCount < 2 ||
    pageCount > 20 ||
    pageCount % 2 !== 0 ||
    typeof pageFormat !== "string" ||
    !validFormats.includes(pageFormat) ||
    (orientation !== "portrait" && orientation !== "landscape")
  ) {
    throw new AppError(
      "The LBL project contains invalid page settings. Please update the project settings.",
      422,
    );
  }

  return {
    pageCount,
    pageFormat: pageFormat as FlyerProjectPageSettings["pageFormat"],
    orientation,
  };
}

export async function loadLblProjectDocuments(
  projectId: string,
): Promise<DocumentProcessingInput> {
  if (!projectId?.trim()) {
    throw new AppError("Project ID is required.", 400);
  }

  const project = await getLblRecord(projectId);

  if (!project) {
    throw new AppError("LBL project not found.", 404);
  }

  const documents = await getLblDocuments(projectId);

  if (!documents || documents.length === 0) {
    throw new AppError(
      "No reference documents found for this project.",
      422,
    );
  }

  const projectInformation: LblProjectInformation = {
    productName: project.productName,
    companyName: project.companyName,
    therapeuticArea: project.therapeuticArea,
    targetAudience: project.targetAudience,
    productDescription: project.productDescription,
  };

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

  return {
    projectInformation,
    documents: uploadedDocuments,
    pageSettings: getPageSettings(
      (project as typeof project & {
        pageSettings?: unknown;
      }).pageSettings,
    ),
  };
}
