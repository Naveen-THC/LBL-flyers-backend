import type {
  FlyerContent,
  FlyerSection,
  ContentFit,
} from "../../ai-content/schemas/flyer-content.schema";

import type {
  PageDimensions,
} from "../services/page-dimension.service";

// ======================================================
// 1. USER DESIGN PREFERENCES
// ======================================================

export interface DesignPreferences {
  creativeInstructions?: string;
  preferredColors?: string[];
  preferredFonts?: string[];
  targetAudience?: string;
  brandGuidelines?: string;
}

// ======================================================
// 2. CONTENT SECTION CONTEXT
// ======================================================

export interface DesignSectionContext {
  sectionIndex: number;
  sectionType: FlyerSection["sectionType"];
  heading: string;
  content: string;
  pageNumber: number;
  wordCount: number;
  characterCount: number;
}

// ======================================================
// 3. IMAGE ASSET CONTEXT
// ======================================================

export interface DesignAssetContext {
  assetId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  pageNumber: number | null;

  widthPx: number;
  heightPx: number;
  aspectRatio: number;

  orientation: "portrait" | "landscape" | "square";

  contentHash: string;
  updatedAt: string;
}

// ======================================================
// 4. PAGE CONTENT CONTEXT
// ======================================================

export interface DesignPageContext {
  pageNumber: number;
  dimensions: PageDimensions;
  sections: DesignSectionContext[];
  assets: DesignAssetContext[];
  totalWords: number;
  totalCharacters: number;
}

// ======================================================
// 5. PRODUCT CONTENT CONTEXT
// ======================================================

export interface DesignProductContext {
  productName: string;
  headline: string;
  subheadline: string;
  disclaimer: string;
}

// ======================================================
// 6. COMPLETE DESIGN CONTEXT
// ======================================================

export interface DesignContext {
  projectId: string;
  draftId: string;

  sourceDraftUpdatedAt: string;
  sourceFingerprint: string;

  product: DesignProductContext;

  pageSettings: FlyerContent["pageSettings"];
  dimensions: PageDimensions;

  contentFit: ContentFit;

  sections: DesignSectionContext[];
  assets: DesignAssetContext[];
  unassignedAssets: DesignAssetContext[];

  pages: DesignPageContext[];

  preferences: DesignPreferences;

  preparedAt: string;
}