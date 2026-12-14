// ======================================================
// 1. DOCUMENT ANALYSIS SCHEMAS
// ======================================================

export {
  documentAnalysisSchema,
  validateDocumentAnalysis,
} from "./document-analysis.schema";

export type {
  DocumentAnalysis,
} from "./document-analysis.schema";

// ======================================================
// 2. FLYER CONTENT SCHEMAS
// ======================================================

export {
  flyerContentBaseSchema,
  flyerContentSchema,
  validateFlyerContent,
  flyerSectionSchema,
  validateFlyerSection,
  omittedContentSchema,
  contentFitSchema,
} from "./flyer-content.schema";

export type {
  FlyerContent,
  FlyerSection,
  OmittedContent,
  ContentFit,
} from "./flyer-content.schema";

// ======================================================
// 3. CONTENT GENERATION SCHEMAS
// ======================================================

export {
  generateFlyerContentParamsSchema,
} from "./generate-flyer-content.schema";

export type {
  GenerateFlyerContentParams,
} from "./generate-flyer-content.schema";

// ======================================================
// 4. FLYER DRAFT SCHEMAS
// ======================================================

export {
  flyerDraftParamsSchema,
  updateFlyerDraftSchema,
} from "./flyer-draft.schema";

export type {
  UpdateFlyerDraftInput,
} from "./flyer-draft.schema";

// ======================================================
// 5. SECTION REGENERATION SCHEMAS
// ======================================================

export {
  regenerateFlyerSectionParamsSchema,
  regenerateFlyerSectionBodySchema,
} from "./regenerate-flyer-section.schema";

export type {
  RegenerateFlyerSectionBody,
} from "./regenerate-flyer-section.schema";

// ======================================================
// 6. FLYER VERSION SCHEMAS
// ======================================================

export {
  flyerDraftVersionParamsSchema,
  flyerDraftVersionsParamsSchema,
} from "./flyer-draft-version.schema";

export type {
  FlyerDraftVersionParams,
} from "./flyer-draft-version.schema";