import { createHash } from "node:crypto";

import {
  getPageContentArea,
  getFlyerPageDimensions,
} from "./page-dimension.service";

import {
  generateFallbackDesignSystem,
  normalizeDesignColor,
  normalizeDesignFont,
  lightenDesignColor,
  darkenDesignColor,
  resolveReadableTextColor,
} from "./design-system.service";

import {
  validateFlyerDesignPlan,
} from "../schemas/flyer-design-plan.schema";

import type {
  DesignBlock,
  DesignBlockPosition,
  DesignWarning,
  FlyerPageDesign,
  FlyerDesignPlan,
} from "../schemas/flyer-design-plan.schema";

import type {
  DesignSystem,
  DesignTextStyle,
} from "../schemas/design-system.schema";

import type {
  DesignContext,
  DesignPageContext,
  DesignAssetContext,
} from "../types/design-context.types";

import type {
  CreativeDesignRequest,
} from "../types/creative-design-provider.types";


// ======================================================
// 1. INTERNAL TYPES
// ======================================================

interface LayoutItem {
  requiredHeight: number;

  createBlock: (
    position: DesignBlockPosition,
  ) => DesignBlock;
}

interface LayoutRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ImagePlacement =
  | "left"
  | "right"
  | "top"
  | "bottom";


// ======================================================
// 2. DETERMINISTIC RANDOM GENERATOR
// ======================================================

function createSeededRandom(seed: string) {
  const hash = createHash("sha256")
    .update(seed)
    .digest();

  let state = hash.readUInt32LE(0);

  return function random(): number {
    state = (
      Math.imul(state, 1664525) +
      1013904223
    ) >>> 0;

    return state / 4294967296;
  };
}


// ======================================================
// 3. NUMERIC HELPERS
// ======================================================

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.min(
    Math.max(value, minimum),
    maximum,
  );
}

function pointsToMm(points: number): number {
  return points * 25.4 / 72;
}

function checkCancellation(
  signal?: AbortSignal,
): void {
  if (signal?.aborted) {
    throw new Error("DESIGN_CANCELLED");
  }
}


// ======================================================
// 4. DYNAMIC COLOR GENERATION
// ======================================================

function hslToHex(
  hue: number,
  saturation: number,
  lightness: number,
): string {
  const h = ((hue % 360) + 360) % 360;

  const s = clamp(saturation, 0, 100) / 100;

  const l = clamp(lightness, 0, 100) / 100;

  const chroma =
    (1 - Math.abs(2 * l - 1)) * s;

  const x =
    chroma *
    (1 - Math.abs((h / 60) % 2 - 1));

  const m = l - chroma / 2;

  let red = 0;
  let green = 0;
  let blue = 0;

  if (h < 60) {
    red = chroma;
    green = x;
  } else if (h < 120) {
    red = x;
    green = chroma;
  } else if (h < 180) {
    green = chroma;
    blue = x;
  } else if (h < 240) {
    green = x;
    blue = chroma;
  } else if (h < 300) {
    red = x;
    blue = chroma;
  } else {
    red = chroma;
    blue = x;
  }

  const toHex = (value: number) =>
    Math.round((value + m) * 255)
      .toString(16)
      .padStart(2, "0");

  return normalizeDesignColor(
    `#${toHex(red)}${toHex(green)}${toHex(blue)}`,
  );
}


// ======================================================
// 5. SELECT AVAILABLE FONT
// ======================================================

function selectDesignFont(
  request: CreativeDesignRequest,
  random: () => number,
): string {
  const availableFonts = [
    ...new Set(
      request.availableFonts.map(
        normalizeDesignFont,
      ),
    ),
  ];

  if (availableFonts.length === 0) {
    throw new Error(
      "No supported design fonts are available.",
    );
  }

  const preferredFonts =
    request.context.preferences.preferredFonts ?? [];

  for (const preferred of preferredFonts) {
    const match = availableFonts.find(
      (font) =>
        font.toLowerCase() ===
        preferred.toLowerCase(),
    );

    if (match) {
      return match;
    }
  }

  const index = Math.floor(
    random() * availableFonts.length,
  );

  return availableFonts[index]!;
}


// ======================================================
// 6. CREATE DYNAMIC DESIGN SYSTEM
// ======================================================

function createDynamicDesignSystem(
  request: CreativeDesignRequest,
  random: () => number,
): DesignSystem {
  const context = request.context;

  const preferredColors =
    context.preferences.preferredColors ?? [];

  const hue = Math.floor(random() * 360);

  const primary = preferredColors[0]
    ? normalizeDesignColor(preferredColors[0])
    : hslToHex(
        hue,
        45 + random() * 25,
        25 + random() * 15,
      );

  const secondary = preferredColors[1]
    ? normalizeDesignColor(preferredColors[1])
    : hslToHex(
        hue + 25 + random() * 50,
        45 + random() * 20,
        40 + random() * 10,
      );

  const accent = preferredColors[2]
    ? normalizeDesignColor(preferredColors[2])
    : hslToHex(
        hue + 100 + random() * 100,
        55 + random() * 20,
        40 + random() * 15,
      );

  const background =
    lightenDesignColor(
      primary,
      0.96 + random() * 0.03,
    );

  const surface =
    lightenDesignColor(primary, 0.91);

  const text =
    resolveReadableTextColor(
      darkenDesignColor(primary, 0.65),
      background,
    );

  const mutedText =
    resolveReadableTextColor(
      darkenDesignColor(primary, 0.2),
      background,
    );

  const fontFamily = selectDesignFont(
    request,
    random,
  );

  return generateFallbackDesignSystem(
    context.dimensions,
    {
      fontFamily,

      colorPalette: {
        primary,
        secondary,
        accent,
        background,
        surface,
        text,
        mutedText,

        border: lightenDesignColor(
          primary,
          0.75,
        ),

        additionalColors:
          preferredColors.slice(3),
      },

      background: {
        type: "solid",
        color: background,
      },
    },
  );
}


// ======================================================
// 7. ESTIMATE TEXT HEIGHT
//
// This is an approximate text measurement.
// Actual font measurement belongs to the renderer.
// ======================================================

function estimateTextHeight(
  text: string,
  widthMm: number,
  style: DesignTextStyle,
): number {
  const fontSizeMm = pointsToMm(
    style.fontSize,
  );

  const averageCharacterWidth = Math.max(
    fontSizeMm * 0.55 +
      pointsToMm(style.letterSpacing),
    fontSizeMm * 0.3,
  );

  const charactersPerLine = Math.max(
    1,
    Math.floor(
      widthMm / averageCharacterWidth,
    ),
  );

  const paragraphs = text.split(/\r?\n/);

  let lines = 0;

  for (const paragraph of paragraphs) {
    const words = paragraph.trim().split(/\s+/);

    let currentLength = 0;

    let paragraphLines = 1;

    for (const word of words) {
      const length = Array.from(word).length;

      if (length > charactersPerLine) {
        if (currentLength > 0) {
          paragraphLines++;
          currentLength = 0;
        }

        paragraphLines += Math.max(
          0,
          Math.ceil(
            length / charactersPerLine,
          ) - 1,
        );

        currentLength =
          length % charactersPerLine ||
          charactersPerLine;

        continue;
      }

      const nextLength =
        currentLength === 0
          ? length
          : currentLength + length + 1;

      if (nextLength > charactersPerLine) {
        paragraphLines++;
        currentLength = length;
      } else {
        currentLength = nextLength;
      }
    }

    lines += paragraphLines;
  }

  return Math.max(
    fontSizeMm * style.lineHeight,
    lines *
      fontSizeMm *
      style.lineHeight *
      1.15,
  );
}


// ======================================================
// 8. CREATE BASE BLOCK PROPERTIES
// ======================================================

function createBaseBlock(
  id: string,
  position: DesignBlockPosition,
  zIndex = 10,
) {
  return {
    id,
    position,
    zIndex,
    opacity: 1,
    rotation: 0,
    style: null,
  };
}


// ======================================================
// 9. CREATE TEXT LAYOUT ITEMS
// ======================================================

function createTextItems(
  context: DesignContext,
  page: DesignPageContext,
  designSystem: DesignSystem,
  widthMm: number,
): LayoutItem[] {
  const items: LayoutItem[] = [];

  const prefix = `page-${page.pageNumber}`;

  const typography = designSystem.typography;

  // Product identity appears on the first page.
  if (page.pageNumber === 1) {
    items.push({
      requiredHeight: estimateTextHeight(
        context.product.productName,
        widthMm,
        typography.productName,
      ),

      createBlock: (position) => ({
        ...createBaseBlock(
          `${prefix}-product-name`,
          position,
        ),

        type: "product_name",
        textStyle: null,
      }),
    });

    items.push({
      requiredHeight: estimateTextHeight(
        context.product.headline,
        widthMm,
        typography.headline,
      ),

      createBlock: (position) => ({
        ...createBaseBlock(
          `${prefix}-headline`,
          position,
        ),

        type: "headline",
        textStyle: null,
      }),
    });

    items.push({
      requiredHeight: estimateTextHeight(
        context.product.subheadline,
        widthMm,
        typography.subheadline,
      ),

      createBlock: (position) => ({
        ...createBaseBlock(
          `${prefix}-subheadline`,
          position,
        ),

        type: "subheadline",
        textStyle: null,
      }),
    });
  }

  // Preserve every section and its page assignment.
  for (const section of page.sections) {
    const headingGap = 2;

    const headingHeight = estimateTextHeight(
      section.heading,
      widthMm,
      typography.sectionHeading,
    );

    const bodyHeight = estimateTextHeight(
      section.content,
      widthMm,
      typography.body,
    );

    items.push({
      requiredHeight:
        headingHeight +
        headingGap +
        bodyHeight,

      createBlock: (position) => ({
        ...createBaseBlock(
          `${prefix}-section-${section.sectionIndex}`,
          position,
        ),

        type: "section",

        sectionIndex: section.sectionIndex,

        displayHeading: true,

        headingStyle: null,

        bodyStyle: null,

        headingGap,
      }),
    });
  }

  // Preserve the disclaimer on the final page.
  if (
    page.pageNumber ===
    context.pageSettings.pageCount
  ) {
    items.push({
      requiredHeight: estimateTextHeight(
        context.product.disclaimer,
        widthMm,
        typography.disclaimer,
      ),

      createBlock: (position) => ({
        ...createBaseBlock(
          `${prefix}-disclaimer`,
          position,
        ),

        type: "disclaimer",

        textStyle: null,
      }),
    });
  }

  return items;
}


// ======================================================
// 10. CALCULATE IMAGE PLACEMENT
// ======================================================

function selectImagePlacement(
  page: DesignPageContext,
  region: LayoutRegion,
  random: () => number,
): ImagePlacement {
  const averageRatio =
    page.assets.reduce(
      (total, asset) =>
        total + asset.aspectRatio,
      0,
    ) / Math.max(1, page.assets.length);

  const regionRatio =
    region.width / region.height;

  if (
    averageRatio < 0.9 ||
    regionRatio > 1.2
  ) {
    return random() < 0.5
      ? "left"
      : "right";
  }

  return random() < 0.5
    ? "top"
    : "bottom";
}


// ======================================================
// 11. DIVIDE TEXT AND IMAGE REGIONS
// ======================================================

function divideLayoutRegion(
  region: LayoutRegion,
  page: DesignPageContext,
  gap: number,
  random: () => number,
): {
  textRegion: LayoutRegion;
  imageRegion: LayoutRegion | null;
} {
  if (page.assets.length === 0) {
    return {
      textRegion: region,
      imageRegion: null,
    };
  }

  const placement = selectImagePlacement(
    page,
    region,
    random,
  );

  const density = clamp(
    page.totalWords / 350,
    0,
    1,
  );

  const imageFraction = clamp(
    0.42 -
      density * 0.15 +
      random() * 0.05,
    0.25,
    0.47,
  );

  if (
    placement === "left" ||
    placement === "right"
  ) {
    const safeGap = Math.min(
      gap,
      region.width * 0.05,
    );

    const availableWidth =
      region.width - safeGap;

    const imageWidth =
      availableWidth * imageFraction;

    const textWidth =
      availableWidth - imageWidth;

    const imageOnLeft =
      placement === "left";

    return {
      textRegion: {
        x: imageOnLeft
          ? region.x + imageWidth + safeGap
          : region.x,

        y: region.y,

        width: textWidth,

        height: region.height,
      },

      imageRegion: {
        x: imageOnLeft
          ? region.x
          : region.x + textWidth + safeGap,

        y: region.y,

        width: imageWidth,

        height: region.height,
      },
    };
  }

  const safeGap = Math.min(
    gap,
    region.height * 0.05,
  );

  const availableHeight =
    region.height - safeGap;

  const imageHeight =
    availableHeight * imageFraction;

  const textHeight =
    availableHeight - imageHeight;

  const imageOnTop =
    placement === "top";

  return {
    textRegion: {
      x: region.x,

      y: imageOnTop
        ? region.y + imageHeight + safeGap
        : region.y,

      width: region.width,

      height: textHeight,
    },

    imageRegion: {
      x: region.x,

      y: imageOnTop
        ? region.y
        : region.y + textHeight + safeGap,

      width: region.width,

      height: imageHeight,
    },
  };
}


// ======================================================
// 12. FIT IMAGE INSIDE AVAILABLE SPACE
// ======================================================

function fitImagePosition(
  asset: DesignAssetContext,
  region: LayoutRegion,
): DesignBlockPosition {
  const aspectRatio =
    asset.widthPx / asset.heightPx;

  if (
    !Number.isFinite(aspectRatio) ||
    aspectRatio <= 0
  ) {
    throw new Error(
      "Invalid image aspect ratio.",
    );
  }

  const width = Math.min(
    region.width,
    region.height * aspectRatio,
  );

  const height = width / aspectRatio;

  return {
    x:
      region.x +
      (region.width - width) / 2,

    y:
      region.y +
      (region.height - height) / 2,

    width,
    height,
  };
}


// ======================================================
// 13. CREATE IMAGE BLOCKS
// ======================================================

function createImageBlocks(
  page: DesignPageContext,
  region: LayoutRegion,
  designSystem: DesignSystem,
  warnings: DesignWarning[],
): DesignBlock[] {
  const blocks: DesignBlock[] = [];

  const count = page.assets.length;

  if (count === 0) {
    return blocks;
  }

  const columns = Math.min(
    count,
    Math.max(
      1,
      Math.ceil(
        Math.sqrt(
          count *
            region.width /
            region.height,
        ),
      ),
    ),
  );

  const rows = Math.ceil(
    count / columns,
  );

  const gap = Math.min(
    designSystem.spacing.imageGap,
    region.width / (columns * 4),
    region.height / (rows * 4),
  );

  const cellWidth =
    (
      region.width -
      gap * (columns - 1)
    ) / columns;

  const cellHeight =
    (
      region.height -
      gap * (rows - 1)
    ) / rows;

  page.assets.forEach((asset, index) => {
    const column = index % columns;

    const row = Math.floor(
      index / columns,
    );

    const position = fitImagePosition(
      asset,
      {
        x:
          region.x +
          column * (cellWidth + gap),

        y:
          region.y +
          row * (cellHeight + gap),

        width: cellWidth,

        height: cellHeight,
      },
    );

    const blockId =
      `page-${page.pageNumber}-image-${index}`;

    if (
      position.width < 12 ||
      position.height < 12
    ) {
      warnings.push({
        code: "image_space_insufficient",

        severity: "warning",

        pageNumber: page.pageNumber,

        blockId,

        message:
          `Image ${asset.assetId} has limited display space.`,
      });
    }

    blocks.push({
      ...createBaseBlock(
        blockId,
        position,
      ),

      type: "image",

      assetId: asset.assetId,

      imageStyle: {
        ...designSystem.imageStyle,
        objectFit: "contain",
      },
    });
  });

  return blocks;
}


// ======================================================
// 14. POSITION TEXT BLOCKS
// ======================================================

function positionTextItems(
  items: LayoutItem[],
  region: LayoutRegion,
  requestedGap: number,
  pageNumber: number,
  warnings: DesignWarning[],
): {
  blocks: DesignBlock[];
  overflowRisk: FlyerPageDesign["overflowRisk"];
} {
  if (items.length === 0) {
    return {
      blocks: [],
      overflowRisk: "low",
    };
  }

  const gap = Math.min(
    requestedGap,
    region.height /
      Math.max(1, items.length * 4),
  );

  const totalGap =
    gap * Math.max(0, items.length - 1);

  const availableHeight =
    region.height - totalGap;

  const requiredHeight = items.reduce(
    (total, item) =>
      total + item.requiredHeight,
    0,
  );

  const fitRatio =
    availableHeight / requiredHeight;

  const overflowRisk:
    FlyerPageDesign["overflowRisk"] =
      fitRatio < 1
        ? "high"
        : fitRatio < 1.15
          ? "medium"
          : "low";

  if (fitRatio < 1.15) {
    warnings.push({
      code: "content_overflow_risk",

      severity:
        fitRatio < 1
          ? "error"
          : "warning",

      pageNumber,

      blockId: null,

      message:
        fitRatio < 1
          ? "Estimated text height exceeds the available region. Rendering must be blocked until the layout is corrected."
          : "Text is close to the estimated available space. Actual rendering must be checked.",
    });
  }

  const allocationScale = Math.min(
    1,
    fitRatio,
  );

  let cursorY = region.y;

  const blocks = items.map((item) => {
    const height =
      item.requiredHeight *
      allocationScale;

    const block = item.createBlock({
      x: region.x,

      y: cursorY,

      width: region.width,

      height,
    });

    cursorY += height + gap;

    return block;
  });

  return {
    blocks,
    overflowRisk,
  };
}


// ======================================================
// 15. CREATE DECORATIVE ELEMENT
// ======================================================

function createDecoration(
  page: DesignPageContext,
  designSystem: DesignSystem,
  random: () => number,
): DesignBlock {
  const width = page.dimensions.widthMm;

  const height = page.dimensions.heightMm;

  const thickness = Math.min(
    designSystem.margins.top * 0.4,
    designSystem.margins.left * 0.4,
    designSystem.margins.right * 0.4,
    3,
  );

  const vertical = random() < 0.5;

  const position = vertical
    ? {
        x: random() < 0.5
          ? 0
          : width - thickness,

        y: 0,

        width: thickness,

        height,
      }
    : {
        x: 0,

        y: 0,

        width,

        height: thickness,
      };

  return {
    ...createBaseBlock(
      `page-${page.pageNumber}-decoration`,
      position,
      0,
    ),

    type: "decoration",

    shape: "rectangle",

    fill: {
      type: "solid",
      color: designSystem.colorPalette.primary,
    },

    points: null,
  };
}


// ======================================================
// 16. GENERATE INDIVIDUAL PAGE
// ======================================================

function generatePageDesign(
  context: DesignContext,
  page: DesignPageContext,
  designSystem: DesignSystem,
  random: () => number,
  warnings: DesignWarning[],
): FlyerPageDesign {
  const area = getPageContentArea(
    page.dimensions,
    designSystem.margins,
  );

  const footerHeight = Math.max(
    5,
    pointsToMm(
      designSystem.typography.pageNumber.fontSize,
    ) * 1.5,
  );

  const footerGap = Math.min(
    3,
    area.height * 0.03,
  );

  const mainRegion: LayoutRegion = {
    x: area.x,

    y: area.y,

    width: area.width,

    height:
      area.height -
      footerHeight -
      footerGap,
  };

  if (mainRegion.height <= 0) {
    throw new Error(
      "Insufficient page content area.",
    );
  }

  const hasText =
    page.pageNumber === 1 ||
    page.pageNumber ===
      context.pageSettings.pageCount ||
    page.sections.length > 0;

  const regions = hasText
    ? divideLayoutRegion(
        mainRegion,
        page,
        designSystem.spacing.imageGap,
        random,
      )
    : {
        textRegion: mainRegion,

        imageRegion:
          page.assets.length > 0
            ? mainRegion
            : null,
      };

  const items = createTextItems(
    context,
    page,
    designSystem,
    regions.textRegion.width,
  );

  const textLayout = positionTextItems(
    items,
    regions.textRegion,
    designSystem.spacing.blockGap,
    page.pageNumber,
    warnings,
  );

  const blocks: DesignBlock[] = [
    createDecoration(
      page,
      designSystem,
      random,
    ),

    ...textLayout.blocks,
  ];

  if (regions.imageRegion) {
    blocks.push(
      ...createImageBlocks(
        page,
        regions.imageRegion,
        designSystem,
        warnings,
      ),
    );
  }

  if (
    items.length === 0 &&
    page.assets.length === 0
  ) {
    warnings.push({
      code: "empty_page",

      severity: "warning",

      pageNumber: page.pageNumber,

      blockId: null,

      message:
        "This page has no assigned medical sections or images.",
    });
  }

  blocks.push({
    ...createBaseBlock(
      `page-${page.pageNumber}-number`,
      {
        x: area.x,

        y:
          area.y +
          area.height -
          footerHeight,

        width: area.width,

        height: footerHeight,
      },
    ),

    type: "page_number",

    textStyle: null,

    format: "number_of_total",
  });

  return {
    pageNumber: page.pageNumber,

    designIntent:
      `Content-driven composition for page ${page.pageNumber}, using assigned medical sections and available image dimensions.`,

    widthMm: page.dimensions.widthMm,

    heightMm: page.dimensions.heightMm,

    background: designSystem.background,

    blocks,

    overflowRisk: textLayout.overflowRisk,
  };
}


// ======================================================
// 17. VALIDATE BASIC CONTEXT CONSISTENCY
// ======================================================

function validateContextConsistency(
  context: DesignContext,
): void {
  const expected = getFlyerPageDimensions(
    context.pageSettings,
  );

  if (
    context.dimensions.widthMm !==
      expected.widthMm ||
    context.dimensions.heightMm !==
      expected.heightMm ||
    context.pages.length !==
      context.pageSettings.pageCount
  ) {
    throw new Error("INVALID_CONTEXT");
  }

  const sectionIndexes = new Set<number>();

  const assetIds = new Set<string>();

  context.pages.forEach((page, index) => {
    if (
      page.pageNumber !== index + 1 ||
      page.dimensions.widthMm !==
        expected.widthMm ||
      page.dimensions.heightMm !==
        expected.heightMm
    ) {
      throw new Error("INVALID_CONTEXT");
    }

    for (const section of page.sections) {
      const source = context.sections.find(
        (item) =>
          item.sectionIndex ===
          section.sectionIndex,
      );

      if (
        !source ||
        sectionIndexes.has(section.sectionIndex) ||
        source.pageNumber !== page.pageNumber ||
        section.pageNumber !== page.pageNumber ||
        source.heading !== section.heading ||
        source.content !== section.content
      ) {
        throw new Error("INVALID_CONTEXT");
      }

      sectionIndexes.add(
        section.sectionIndex,
      );
    }

    for (const asset of page.assets) {
      const source = context.assets.find(
        (item) =>
          item.assetId === asset.assetId,
      );

      if (
        !source ||
        assetIds.has(asset.assetId) ||
        source.pageNumber !== page.pageNumber ||
        asset.pageNumber !== page.pageNumber ||
        source.widthPx !== asset.widthPx ||
        source.heightPx !== asset.heightPx
      ) {
        throw new Error("INVALID_CONTEXT");
      }

      assetIds.add(asset.assetId);
    }
  });

  const assignedAssets =
    context.assets.filter(
      (asset) => asset.pageNumber !== null,
    );

  if (
    sectionIndexes.size !==
      context.sections.length ||
    assetIds.size !== assignedAssets.length
  ) {
    throw new Error("INVALID_CONTEXT");
  }
}


// ======================================================
// 18. GENERATE COMPLETE DESIGN PLAN
// ======================================================

export function generateDynamicDesignPlan(
  request: CreativeDesignRequest,
): FlyerDesignPlan {
  checkCancellation(request.signal);

  const context = request.context;

  validateContextConsistency(context);

  const random = createSeededRandom(
    `${context.sourceFingerprint}:${request.variationSeed}`,
  );

  const designSystem =
    createDynamicDesignSystem(
      request,
      random,
    );

  const warnings: DesignWarning[] = [];

  if (context.contentFit.overflowDetected) {
    warnings.push({
      code: "source_content_omitted",

      severity: "error",

      pageNumber: null,

      blockId: null,

      message:
        "The saved source draft reports omitted content. Resolve the source content overflow before final document generation.",
    });
  }

  for (const asset of context.assets) {
    if (asset.pageNumber === null) {
      warnings.push({
        code: "unassigned_image",

        severity: "warning",

        pageNumber: null,

        blockId: null,

        message:
          `Image ${asset.assetId} is not assigned to a page.`,
      });
    }
  }

  const pages: FlyerPageDesign[] = [];

  for (const page of context.pages) {
    checkCancellation(request.signal);

    pages.push(
      generatePageDesign(
        context,
        page,
        designSystem,
        random,
        warnings,
      ),
    );
  }

  const designPlan: FlyerDesignPlan = {
    schemaVersion: 2,

    projectId: context.projectId,

    draftId: context.draftId,

    sourceDraftUpdatedAt:
      context.sourceDraftUpdatedAt,

    sourceFingerprint:
      context.sourceFingerprint,

    planningMethod: "rule_based",

    generationId: request.generationId,

    variationSeed: request.variationSeed,

    concept: {
      name: "Adaptive Editorial Composition",

      description:
        "A content-driven pharmaceutical flyer composition generated from page geometry, content density and assigned image dimensions.",

      visualStyle:
        "Adaptive professional editorial design",

      designRationale:
        "The local provider calculates seeded color variations, available typography, text regions and image placement while retaining references to the saved medical content.",

      keywords: [
        "professional",
        "adaptive",
        "editorial",
        "readability",
        "pharmaceutical",
      ],
    },

    pageSettings: context.pageSettings,

    designSystem,

    pages,

    warnings,

    reviewRequired: true,

    status: "draft",

    generatedAt: new Date().toISOString(),
  };

  return validateFlyerDesignPlan(
    designPlan,
  );
}