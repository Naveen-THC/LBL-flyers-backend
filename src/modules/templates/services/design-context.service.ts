import { createHash } from "node:crypto";
import sharp from "sharp";

import { AppError } from "../../../shared/errors";

import {
  getProjectFlyerDraft,
} from "../../ai-content/services/generated-flyer-draft.service";

import {
  validateFlyerContent,
} from "../../ai-content/schemas/flyer-content.schema";

import {
  listFlyerAssets,
  downloadFlyerAsset,
} from "../../flyer-assets/services/flyer-asset.service";

import {
  getFlyerPageDimensions,
} from "./page-dimension.service";

import {
  normalizeDesignColor,
  normalizeDesignFont,
} from "./design-system.service";

import type {
  DesignContext,
  DesignPreferences,
  DesignSectionContext,
  DesignAssetContext,
  DesignPageContext,
} from "../types/design-context.types";


// ======================================================
// 1. CONFIGURATION
// ======================================================

const MAX_IMAGE_PIXELS = 25_000_000;

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;


// ======================================================
// 2. TEXT UTILITIES
// ======================================================

function countWords(text: string): number {
  const normalized = text.trim();

  if (!normalized) {
    return 0;
  }

  return normalized.split(/\s+/).length;
}

function countCharacters(text: string): number {
  return Array.from(text).length;
}


// ======================================================
// 3. VALIDATE IDENTIFIERS
// ======================================================

function validateIdentifier(
  value: string,
  fieldName: string,
): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.includes("/") ||
    value === "." ||
    value === ".."
  ) {
    throw new AppError(
      `Invalid ${fieldName}.`,
      400,
    );
  }

  return value.trim();
}


// ======================================================
// 4. OPTIONAL DESIGN PREFERENCES
// ======================================================

function normalizeOptionalText(
  value: string | undefined,
  maximumLength: number,
  fieldName: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value !== "string") {
    throw new AppError(
      `${fieldName} must be a string.`,
      400,
    );
  }

  const normalized = value.trim();

  if (!normalized) {
    return undefined;
  }

  if (normalized.length > maximumLength) {
    throw new AppError(
      `${fieldName} exceeds the allowed length.`,
      400,
    );
  }

  return normalized;
}

function normalizeDesignPreferences(
  preferences: DesignPreferences,
): DesignPreferences {
  const normalized: DesignPreferences = {};

  const creativeInstructions = normalizeOptionalText(
    preferences.creativeInstructions,
    3000,
    "Creative instructions",
  );

  const targetAudience = normalizeOptionalText(
    preferences.targetAudience,
    500,
    "Target audience",
  );

  const brandGuidelines = normalizeOptionalText(
    preferences.brandGuidelines,
    5000,
    "Brand guidelines",
  );

  if (creativeInstructions) {
    normalized.creativeInstructions =
      creativeInstructions;
  }

  if (targetAudience) {
    normalized.targetAudience =
      targetAudience;
  }

  if (brandGuidelines) {
    normalized.brandGuidelines =
      brandGuidelines;
  }

  if (preferences.preferredColors !== undefined) {
    if (
      !Array.isArray(preferences.preferredColors) ||
      preferences.preferredColors.length > 20 ||
      preferences.preferredColors.some(
        (color) => typeof color !== "string",
      )
    ) {
      throw new AppError(
        "A maximum of 20 valid preferred colors is allowed.",
        400,
      );
    }

    normalized.preferredColors = [
      ...new Set(
        preferences.preferredColors.map(
          normalizeDesignColor,
        ),
      ),
    ];
  }

  if (preferences.preferredFonts !== undefined) {
    if (
      !Array.isArray(preferences.preferredFonts) ||
      preferences.preferredFonts.length > 10 ||
      preferences.preferredFonts.some(
        (font) => typeof font !== "string",
      )
    ) {
      throw new AppError(
        "A maximum of 10 valid preferred fonts is allowed.",
        400,
      );
    }

    normalized.preferredFonts = [
      ...new Set(
        preferences.preferredFonts.map(
          normalizeDesignFont,
        ),
      ),
    ];
  }

  return normalized;
}


// ======================================================
// 5. SOURCE FINGERPRINT UTILITIES
// ======================================================

function sortObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectKeys);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([first], [second]) =>
          first < second ? -1 : first > second ? 1 : 0,
        )
        .map(([key, item]) => [
          key,
          sortObjectKeys(item),
        ]),
    );
  }

  return value;
}

function createSourceFingerprint(
  source: unknown,
): string {
  const normalized = sortObjectKeys(source);

  return createHash("sha256")
    .update(JSON.stringify(normalized))
    .digest("hex");
}


// ======================================================
// 6. IMAGE ORIENTATION
// ======================================================

function getImageOrientation(
  width: number,
  height: number,
): DesignAssetContext["orientation"] {
  if (width === height) {
    return "square";
  }

  return width > height
    ? "landscape"
    : "portrait";
}


// ======================================================
// 7. BUILD INDIVIDUAL IMAGE CONTEXT
// ======================================================

async function buildAssetContext(
  projectId: string,
  draftId: string,
  asset: Awaited<
    ReturnType<typeof listFlyerAssets>
  >[number],
  pageCount: number,
): Promise<DesignAssetContext> {
  const assetId = validateIdentifier(
    asset.id,
    "asset ID",
  );

  const pageNumber = asset.pageNumber ?? null;

  if (
    pageNumber !== null &&
    (
      !Number.isInteger(pageNumber) ||
      pageNumber < 1 ||
      pageNumber > pageCount
    )
  ) {
    throw new AppError(
      `Image ${assetId} has an invalid page assignment.`,
      409,
    );
  }

  if (
    typeof asset.fileName !== "string" ||
    typeof asset.fileType !== "string" ||
    typeof asset.updatedAt !== "string" ||
    !Number.isInteger(asset.fileSize) ||
    asset.fileSize <= 0 ||
    asset.fileSize > MAX_IMAGE_SIZE
  ) {
    throw new AppError(
      `Image ${assetId} has invalid metadata.`,
      409,
    );
  }

  const downloadedAsset = await downloadFlyerAsset(
    projectId,
    draftId,
    assetId,
  );

  const buffer = downloadedAsset.buffer;

  if (
    !buffer.length ||
    buffer.length > MAX_IMAGE_SIZE ||
    buffer.length !== asset.fileSize
  ) {
    throw new AppError(
      `Image ${assetId} has invalid file data.`,
      409,
    );
  }

  let width: number;
  let height: number;

  try {
    const metadata = await sharp(buffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,
      failOn: "warning",
    }).metadata();

    if (
      !metadata.width ||
      !metadata.height ||
      (metadata.pages ?? 1) > 1
    ) {
      throw new Error(
        "Invalid image dimensions.",
      );
    }

    const rotated = [5, 6, 7, 8].includes(
      metadata.orientation ?? 1,
    );

    // Account for EXIF image orientation.
    width = rotated
      ? metadata.height
      : metadata.width;

    height = rotated
      ? metadata.width
      : metadata.height;

  } catch {
    throw new AppError(
      `Unable to read image metadata for ${assetId}.`,
      409,
    );
  }

  return {
    assetId,

    fileName: asset.fileName,
    fileType: asset.fileType,
    fileSize: asset.fileSize,

    pageNumber,

    widthPx: width,
    heightPx: height,

    aspectRatio:
      Math.round((width / height) * 10000) / 10000,

    orientation: getImageOrientation(
      width,
      height,
    ),

    contentHash: createHash("sha256")
      .update(buffer)
      .digest("hex"),

    updatedAt: asset.updatedAt,
  };
}


// ======================================================
// 8. BUILD COMPLETE IMAGE CONTEXT
// ======================================================

async function buildAssetsContext(
  projectId: string,
  draftId: string,
  pageCount: number,
): Promise<DesignAssetContext[]> {
  const assets = await listFlyerAssets(
    projectId,
    draftId,
  );

  const results: DesignAssetContext[] = [];

  // Process sequentially to limit concurrent image
  // downloads and memory consumption.
  for (const asset of assets) {
    const context = await buildAssetContext(
      projectId,
      draftId,
      asset,
      pageCount,
    );

    results.push(context);
  }

  return results.sort((first, second) =>
    first.assetId < second.assetId
      ? -1
      : first.assetId > second.assetId
        ? 1
        : 0,
  );
}


// ======================================================
// 9. BUILD COMPLETE DESIGN CONTEXT
// ======================================================

export async function buildDesignContext(
  projectId: string,
  draftId: string,
  preferences: DesignPreferences = {},
): Promise<DesignContext> {
  const normalizedProjectId = validateIdentifier(
    projectId,
    "project ID",
  );

  const normalizedDraftId = validateIdentifier(
    draftId,
    "draft ID",
  );

  if (
    preferences === null ||
    typeof preferences !== "object" ||
    Array.isArray(preferences)
  ) {
    throw new AppError(
      "Invalid design preferences.",
      400,
    );
  }

  const normalizedPreferences =
    normalizeDesignPreferences(preferences);

  // Retrieve the latest saved flyer draft.
  const draft = await getProjectFlyerDraft(
    normalizedProjectId,
    normalizedDraftId,
  );

  // Validate existing flyer content.
  const flyerContent = validateFlyerContent(
    draft.flyerContent,
  );

  const pageSettings = flyerContent.pageSettings;

  const dimensions = getFlyerPageDimensions(
    pageSettings,
  );

  const pageCount = pageSettings.pageCount;

  // Prepare all existing medical content sections.
  const sections: DesignSectionContext[] =
    flyerContent.sections.map(
      (section, sectionIndex) => ({
        sectionIndex,

        sectionType: section.sectionType,

        heading: section.heading,

        content: section.content,

        pageNumber: section.pageNumber,

        wordCount: countWords(
          `${section.heading} ${section.content}`,
        ),

        characterCount: countCharacters(
          `${section.heading} ${section.content}`,
        ),
      }),
    );

  // Prepare uploaded image information.
  const assets = await buildAssetsContext(
    normalizedProjectId,
    normalizedDraftId,
    pageCount,
  );

  // Identify images that are not assigned to a page.
  const unassignedAssets = assets.filter(
    (asset) => asset.pageNumber === null,
  );

  // Build the context of every individual page.
  const pages: DesignPageContext[] = Array.from(
    { length: pageCount },
    (_, index) => {
      const pageNumber = index + 1;

      const pageSections = sections.filter(
        (section) =>
          section.pageNumber === pageNumber,
      );

      const pageAssets = assets.filter(
        (asset) =>
          asset.pageNumber === pageNumber,
      );

      return {
        pageNumber,

        dimensions: { ...dimensions },

        sections: pageSections,

        assets: pageAssets,

        totalWords: pageSections.reduce(
          (total, section) =>
            total + section.wordCount,
          0,
        ),

        totalCharacters: pageSections.reduce(
          (total, section) =>
            total + section.characterCount,
          0,
        ),
      };
    },
  );

  // Ensure the draft did not change during preparation.
  const latestDraft = await getProjectFlyerDraft(
    normalizedProjectId,
    normalizedDraftId,
  );

  if (latestDraft.updatedAt !== draft.updatedAt) {
    throw new AppError(
      "Flyer content changed during design preparation. Please try again.",
      409,
    );
  }

  // Check whether image metadata changed during preparation.
  const latestAssets = await listFlyerAssets(
    normalizedProjectId,
    normalizedDraftId,
  );

  const originalAssetSnapshot = assets.map(
    (asset) => ({
      assetId: asset.assetId,
      updatedAt: asset.updatedAt,
      pageNumber: asset.pageNumber,
      fileSize: asset.fileSize,
    }),
  );

  const latestAssetSnapshot = latestAssets
    .map((asset) => ({
      assetId: asset.id,
      updatedAt: asset.updatedAt,
      pageNumber: asset.pageNumber ?? null,
      fileSize: asset.fileSize,
    }))
    .sort((first, second) =>
      first.assetId < second.assetId
        ? -1
        : first.assetId > second.assetId
          ? 1
          : 0,
    );

  if (
    createSourceFingerprint(originalAssetSnapshot) !==
    createSourceFingerprint(latestAssetSnapshot)
  ) {
    throw new AppError(
      "Flyer images changed during design preparation. Please try again.",
      409,
    );
  }

  // Create a fingerprint of the source content and assets.
  const sourceFingerprint = createSourceFingerprint({
    projectId: normalizedProjectId,

    draftId: normalizedDraftId,

    sourceDraftUpdatedAt: draft.updatedAt,

    flyerContent,

    assets,
  });

  // Return the complete provider-independent context.
  return {
    projectId: normalizedProjectId,

    draftId: normalizedDraftId,

    sourceDraftUpdatedAt: draft.updatedAt,

    sourceFingerprint,

    product: {
      productName: flyerContent.productName,

      headline: flyerContent.headline,

      subheadline: flyerContent.subheadline,

      disclaimer: flyerContent.disclaimer,
    },

    pageSettings,

    dimensions,

    contentFit: flyerContent.contentFit,

    sections,

    assets,

    unassignedAssets,

    pages,

    preferences: normalizedPreferences,

    preparedAt: new Date().toISOString(),
  };
}