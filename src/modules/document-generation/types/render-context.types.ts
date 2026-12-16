import type {
  DesignContext,
} from "../../templates/types/design-context.types";

import type {
  FlyerDesignPlan,
} from "../../templates/schemas/flyer-design-plan.schema";

export interface RenderAsset {
  assetId: string;
  dataUrl: string;
  contentHash: string;
  widthPx: number;
  heightPx: number;
}

export interface FlyerRenderContext {
  projectId: string;
  draftId: string;
  designId: string;

  source: DesignContext;
  designPlan: FlyerDesignPlan;

  assets: Record<string, RenderAsset>;

  reviewRequired: true;
  preparedAt: string;
}

export interface RenderValidationIssue {
  pageNumber: number;
  blockId: string;
  code: "TEXT_OVERFLOW" | "PAGE_OVERFLOW";
  message: string;
}

export interface RenderValidationResult {
  valid: boolean;
  issues: RenderValidationIssue[];
  reviewRequired: true;
}