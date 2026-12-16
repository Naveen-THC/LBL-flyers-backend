import type {
  RenderValidationResult,
} from "./render-context.types";

export type FlyerExportFormat =
  | "pdf"
  | "png"
  | "jpeg";

export interface FlyerRenderInput {
  projectId: string;
  draftId: string;
  designId: string;
}

export interface FlyerExportInput
  extends FlyerRenderInput {
  format: FlyerExportFormat;

  pageNumber?: number;

  quality?: number;
}

export interface FlyerPreviewInput
  extends FlyerRenderInput {
  pageNumber: number;
}

export interface FlyerExportResult {
  buffer: Buffer;

  fileName: string;

  mimeType: string;

  format: FlyerExportFormat;

  pageCount: number;

  pageNumber: number | null;

  fileSize: number;

  validation: RenderValidationResult;

  reviewRequired: true;
}

export interface FlyerHtmlPreviewResult {
  html: string;

  pageCount: number;

  validation: RenderValidationResult;

  reviewRequired: true;
}