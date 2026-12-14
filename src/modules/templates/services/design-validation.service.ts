import {
  flyerDesignPlanSchema,
} from "../schemas/flyer-design-plan.schema";

import {
  validateDesignValidationReport,
} from "../schemas/design-validation.schema";

import {
  getFlyerPageDimensions,
} from "./page-dimension.service";

import {
  getColorContrastRatio,
  isSupportedDesignFont,
} from "./design-system.service";

import type {
  DesignBlock,
  FlyerDesignPlan,
  FlyerPageDesign,
} from "../schemas/flyer-design-plan.schema";

import type {
  DesignBackground,
  DesignTextStyle,
} from "../schemas/design-system.schema";

import type {
  DesignValidationIssue,
  DesignValidationReport,
} from "../schemas/design-validation.schema";

import type {
  DesignContext,
} from "../types/design-context.types";

// ======================================================
// 1. VALIDATION INPUT
// ======================================================

export interface ValidateFlyerDesignInput {
  designPlan: unknown;

  context: DesignContext;

  availableFonts: readonly string[];
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const GEOMETRY_TOLERANCE = 0.001;

const MINIMUM_TEXT_CONTRAST = 4.5;

const MINIMUM_IMAGE_SIZE_MM = 12;

// ======================================================
// 2. ISSUE HELPER
// ======================================================

function addIssue(
  issues: DesignValidationIssue[],
  issue: DesignValidationIssue,
): void {
  issues.push(issue);
}

// ======================================================
// 3. SOURCE VALIDATION
// ======================================================

function validateSource(
  plan: FlyerDesignPlan,
  context: DesignContext,
  issues: DesignValidationIssue[],
): void {
  if (plan.projectId !== context.projectId) {
    addIssue(issues, {
      code: "PROJECT_MISMATCH",
      category: "source",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The design belongs to a different project.",
      recommendation:
        "Regenerate the design using the correct project.",
    });
  }

  if (plan.draftId !== context.draftId) {
    addIssue(issues, {
      code: "DRAFT_MISMATCH",
      category: "source",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The design belongs to a different content draft.",
      recommendation:
        "Use the latest correct content draft.",
    });
  }

  if (
    plan.sourceDraftUpdatedAt !==
    context.sourceDraftUpdatedAt
  ) {
    addIssue(issues, {
      code: "STALE_SOURCE_DRAFT",
      category: "source",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The source content draft has changed.",
      recommendation:
        "Rebuild the design context and regenerate the design.",
    });
  }

  if (
    plan.sourceFingerprint !==
    context.sourceFingerprint
  ) {
    addIssue(issues, {
      code: "SOURCE_FINGERPRINT_MISMATCH",
      category: "source",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The design source fingerprint does not match.",
      recommendation:
        "Regenerate the design from the latest content and assets.",
    });
  }

  if (
    plan.pageSettings.pageCount !==
      context.pageSettings.pageCount ||
    plan.pageSettings.pageFormat !==
      context.pageSettings.pageFormat ||
    plan.pageSettings.orientation !==
      context.pageSettings.orientation
  ) {
    addIssue(issues, {
      code: "PAGE_SETTINGS_MISMATCH",
      category: "source",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The design page settings do not match the source draft.",
      recommendation:
        "Use the original saved page settings.",
    });
  }

  if (context.contentFit.overflowDetected) {
    addIssue(issues, {
      code: "SOURCE_CONTENT_OMITTED",
      category: "content",
      severity: "error",
      pageNumber: null,
      blockId: null,
      message:
        "The source draft reports omitted content.",
      recommendation:
        "Review the omitted content and resolve the source overflow.",
    });
  }
}

// ======================================================
// 4. MEDICAL CONTENT REFERENCE VALIDATION
// ======================================================

function validateContentReferences(
  plan: FlyerDesignPlan,
  context: DesignContext,
  issues: DesignValidationIssue[],
): number {
  const sections = new Map(
    context.sections.map((section) => [
      section.sectionIndex,
      section,
    ]),
  );

  const occurrences = new Map<number, number>();

  const identityCounts = {
    product_name: 0,
    headline: 0,
    subheadline: 0,
    disclaimer: 0,
  };

  for (const page of plan.pages) {
    for (const block of page.blocks) {
      if (
        block.type === "product_name" ||
        block.type === "headline" ||
        block.type === "subheadline" ||
        block.type === "disclaimer"
      ) {
        identityCounts[block.type]++;
      }

      if (block.type !== "section") {
        continue;
      }

      const section = sections.get(
        block.sectionIndex,
      );

      if (!section) {
        addIssue(issues, {
          code: "INVALID_SECTION_REFERENCE",
          category: "content",
          severity: "error",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            `Section ${block.sectionIndex} does not exist.`,
          recommendation:
            "Reference only sections from the saved content draft.",
        });

        continue;
      }

      occurrences.set(
        block.sectionIndex,
        (occurrences.get(block.sectionIndex) ?? 0) + 1,
      );

      if (
        section.pageNumber !== page.pageNumber
      ) {
        addIssue(issues, {
          code: "INCORRECT_SECTION_PAGE",
          category: "content",
          severity: "error",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            `Section ${block.sectionIndex} belongs to page ${section.pageNumber}.`,
          recommendation:
            "Preserve the saved medical section page assignment.",
        });
      }
    }
  }

  for (const section of context.sections) {
    const count =
      occurrences.get(section.sectionIndex) ?? 0;

    if (count === 0) {
      addIssue(issues, {
        code: "MISSING_SECTION",
        category: "content",
        severity: "error",
        pageNumber: section.pageNumber,
        blockId: null,
        message:
          `Medical section ${section.sectionIndex} is missing.`,
        recommendation:
          "Include the missing section without rewriting its content.",
      });
    }

    if (count > 1) {
      addIssue(issues, {
        code: "DUPLICATE_SECTION",
        category: "content",
        severity: "error",
        pageNumber: section.pageNumber,
        blockId: null,
        message:
          `Medical section ${section.sectionIndex} appears ${count} times.`,
        recommendation:
          "Remove unintended duplicate section references.",
      });
    }
  }

  const requiredFields = [
    {
      type: "product_name",
      code: "MISSING_PRODUCT_NAME",
      label: "Product name",
    },
    {
      type: "headline",
      code: "MISSING_HEADLINE",
      label: "Headline",
    },
    {
      type: "subheadline",
      code: "MISSING_SUBHEADLINE",
      label: "Subheadline",
    },
    {
      type: "disclaimer",
      code: "MISSING_DISCLAIMER",
      label: "Disclaimer",
    },
  ] as const;

  for (const field of requiredFields) {
    if (identityCounts[field.type] === 0) {
      addIssue(issues, {
        code: field.code,
        category: "content",
        severity: "error",
        pageNumber: null,
        blockId: null,
        message:
          `${field.label} is missing from the design.`,
        recommendation:
          `Include the saved ${field.label.toLowerCase()} in the design.`,
      });
    }
  }

  return occurrences.size;
}

// ======================================================
// 5. ASSET REFERENCE VALIDATION
// ======================================================

function validateAssetReferences(
  plan: FlyerDesignPlan,
  context: DesignContext,
  issues: DesignValidationIssue[],
): number {
  const assets = new Map(
    context.assets.map((asset) => [
      asset.assetId,
      asset,
    ]),
  );

  const imageOccurrences = new Map<string, number>();

  function checkAsset(
    assetId: string,
    pageNumber: number | null,
    blockId: string | null,
    isImageBlock: boolean,
  ): void {
    const asset = assets.get(assetId);

    if (!asset) {
      addIssue(issues, {
        code: "INVALID_ASSET_REFERENCE",
        category: "assets",
        severity: "error",
        pageNumber,
        blockId,
        message:
          `Asset ${assetId} does not belong to the source draft.`,
        recommendation:
          "Use only assets supplied in the current design context.",
      });

      return;
    }

    if (asset.pageNumber === null) {
      addIssue(issues, {
        code: "UNASSIGNED_ASSET_USED",
        category: "assets",
        severity: "error",
        pageNumber,
        blockId,
        message:
          `Unassigned asset ${assetId} is used in the design.`,
        recommendation:
          "Assign the image to a page before using it.",
      });

      return;
    }

    if (
      pageNumber === null ||
      asset.pageNumber !== pageNumber
    ) {
      addIssue(issues, {
        code: "INCORRECT_ASSET_PAGE",
        category: "assets",
        severity: "error",
        pageNumber,
        blockId,
        message:
          `Asset ${assetId} belongs to page ${asset.pageNumber}.`,
        recommendation:
          "Use the asset only on its assigned page.",
      });

      return;
    }

    if (isImageBlock) {
      imageOccurrences.set(
        assetId,
        (imageOccurrences.get(assetId) ?? 0) + 1,
      );
    }
  }

  function checkBackground(
    background: DesignBackground | null,
    pageNumber: number | null,
    blockId: string | null,
  ): void {
    if (background?.type === "image") {
      checkAsset(
        background.assetId,
        pageNumber,
        blockId,
        false,
      );
    }
  }

  // A shared background cannot use a page-assigned
  // image across multiple pages.
  checkBackground(
    plan.designSystem.background,
    null,
    null,
  );

  for (const page of plan.pages) {
    checkBackground(
      page.background,
      page.pageNumber,
      null,
    );

    for (const block of page.blocks) {
      checkBackground(
        block.style?.background ?? null,
        page.pageNumber,
        block.id,
      );

      if (block.type === "decoration") {
        checkBackground(
          block.fill,
          page.pageNumber,
          block.id,
        );
      }

      if (block.type === "image") {
        checkAsset(
          block.assetId,
          page.pageNumber,
          block.id,
          true,
        );

        if (
          block.position.width <
            MINIMUM_IMAGE_SIZE_MM ||
          block.position.height <
            MINIMUM_IMAGE_SIZE_MM
        ) {
          addIssue(issues, {
            code: "INSUFFICIENT_IMAGE_SPACE",
            category: "assets",
            severity: "warning",
            pageNumber: page.pageNumber,
            blockId: block.id,
            message:
              "The image has limited display space.",
            recommendation:
              "Review image readability and available space.",
          });
        }
      }
    }
  }

  for (const asset of context.assets) {
    if (asset.pageNumber === null) {
      addIssue(issues, {
        code: "UNASSIGNED_ASSET",
        category: "assets",
        severity: "warning",
        pageNumber: null,
        blockId: null,
        message:
          `Asset ${asset.assetId} has no assigned page.`,
        recommendation:
          "Assign the asset if it is required in the flyer.",
      });

      continue;
    }

    const count =
      imageOccurrences.get(asset.assetId) ?? 0;

    if (count === 0) {
      addIssue(issues, {
        code: "MISSING_ASSIGNED_ASSET",
        category: "assets",
        severity: "error",
        pageNumber: asset.pageNumber,
        blockId: null,
        message:
          `Assigned asset ${asset.assetId} has no image block.`,
        recommendation:
          "Include the assigned image in the design.",
      });
    }

    if (count > 1) {
      addIssue(issues, {
        code: "DUPLICATE_ASSET",
        category: "assets",
        severity: "warning",
        pageNumber: asset.pageNumber,
        blockId: null,
        message:
          `Asset ${asset.assetId} appears ${count} times.`,
        recommendation:
          "Confirm that repeated image usage is intentional.",
      });
    }
  }

  return imageOccurrences.size;
}

// ======================================================
// 6. ROTATED BLOCK BOUNDARIES
// ======================================================

function getBlockBounds(
  block: DesignBlock,
): Bounds {
  const {
    x,
    y,
    width,
    height,
  } = block.position;

  const radians =
    block.rotation * Math.PI / 180;

  const cos = Math.abs(Math.cos(radians));

  const sin = Math.abs(Math.sin(radians));

  const rotatedWidth =
    width * cos + height * sin;

  const rotatedHeight =
    width * sin + height * cos;

  const centerX = x + width / 2;

  const centerY = y + height / 2;

  return {
    left: centerX - rotatedWidth / 2,
    top: centerY - rotatedHeight / 2,
    right: centerX + rotatedWidth / 2,
    bottom: centerY + rotatedHeight / 2,
  };
}

// ======================================================
// 7. OVERLAP DETECTION
// ======================================================

function getIntersectionArea(
  first: Bounds,
  second: Bounds,
): number {
  const width = Math.max(
    0,
    Math.min(first.right, second.right) -
      Math.max(first.left, second.left),
  );

  const height = Math.max(
    0,
    Math.min(first.bottom, second.bottom) -
      Math.max(first.top, second.top),
  );

  return width * height;
}

function getBoundsArea(
  bounds: Bounds,
): number {
  return (
    (bounds.right - bounds.left) *
    (bounds.bottom - bounds.top)
  );
}

function validatePageOverlap(
  page: FlyerPageDesign,
  issues: DesignValidationIssue[],
): void {
  const entries = page.blocks.map((block) => ({
    block,
    bounds: getBlockBounds(block),
  }));

  for (let i = 0; i < entries.length; i++) {
    for (
      let j = i + 1;
      j < entries.length;
      j++
    ) {
      const first = entries[i]!;
      const second = entries[j]!;

      const overlapArea = getIntersectionArea(
        first.bounds,
        second.bounds,
      );

      if (
        overlapArea <= GEOMETRY_TOLERANCE
      ) {
        continue;
      }

      const smallerArea = Math.min(
        getBoundsArea(first.bounds),
        getBoundsArea(second.bounds),
      );

      if (smallerArea <= 0) {
        continue;
      }

      const overlapRatio =
        overlapArea / smallerArea;

      if (overlapRatio < 0.01) {
        continue;
      }

      const firstDecoration =
        first.block.type === "decoration";

      const secondDecoration =
        second.block.type === "decoration";

      // Decorative elements may intentionally overlap.
      if (
        firstDecoration &&
        secondDecoration
      ) {
        continue;
      }

      if (
        firstDecoration ||
        secondDecoration
      ) {
        const decoration = firstDecoration
          ? first.block
          : second.block;

        const content = firstDecoration
          ? second.block
          : first.block;

        if (
          decoration.zIndex >= content.zIndex &&
          decoration.opacity > 0
        ) {
          addIssue(issues, {
            code:
              "POTENTIAL_DECORATIVE_OBSTRUCTION",
            category: "geometry",
            severity: "warning",
            pageNumber: page.pageNumber,
            blockId: content.id,
            message:
              `Decoration ${decoration.id} may obstruct ${content.id}.`,
            recommendation:
              "Review the decorative layer and content visibility.",
          });
        }

        continue;
      }

      const bothUnrotated =
        first.block.rotation % 360 === 0 &&
        second.block.rotation % 360 === 0;

      const involvesText =
        first.block.type !== "image" ||
        second.block.type !== "image";

      addIssue(issues, {
        code: "ELEMENT_OVERLAP",
        category: "geometry",

        severity:
          bothUnrotated && involvesText
            ? "error"
            : "warning",

        pageNumber: page.pageNumber,

        blockId: first.block.id,

        message:
          `Blocks ${first.block.id} and ${second.block.id} overlap.`,

        recommendation:
          "Review block positioning and prevent content obstruction.",
      });
    }
  }
}

// ======================================================
// 8. PAGE GEOMETRY VALIDATION
// ======================================================

function validateGeometry(
  plan: FlyerDesignPlan,
  context: DesignContext,
  issues: DesignValidationIssue[],
): void {
  const expected = getFlyerPageDimensions(
    context.pageSettings,
  );

  for (const page of plan.pages) {
    if (
      Math.abs(
        page.widthMm - expected.widthMm,
      ) > GEOMETRY_TOLERANCE ||
      Math.abs(
        page.heightMm - expected.heightMm,
      ) > GEOMETRY_TOLERANCE
    ) {
      addIssue(issues, {
        code: "INVALID_PAGE_DIMENSIONS",
        category: "geometry",
        severity: "error",
        pageNumber: page.pageNumber,
        blockId: null,
        message:
          "The page dimensions do not match the requested format.",
        recommendation:
          "Use the exact dimensions from the saved page settings.",
      });
    }

    for (const block of page.blocks) {
      const bounds = getBlockBounds(block);

      if (
        bounds.left < -GEOMETRY_TOLERANCE ||
        bounds.top < -GEOMETRY_TOLERANCE ||
        bounds.right >
          page.widthMm + GEOMETRY_TOLERANCE ||
        bounds.bottom >
          page.heightMm + GEOMETRY_TOLERANCE
      ) {
        addIssue(issues, {
          code: "ELEMENT_OUTSIDE_PAGE",
          category: "geometry",
          severity: "error",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            `Block ${block.id} extends outside the page.`,
          recommendation:
            "Move or resize the block within the page boundaries.",
        });
      }
    }

    validatePageOverlap(page, issues);
  }
}

// ======================================================
// 9. RESOLVE EFFECTIVE TEXT STYLES
// ======================================================

function getBlockTextStyles(
  block: DesignBlock,
  plan: FlyerDesignPlan,
): DesignTextStyle[] {
  const typography =
    plan.designSystem.typography;

  switch (block.type) {
    case "product_name":
      return [
        block.textStyle ??
          typography.productName,
      ];

    case "headline":
      return [
        block.textStyle ??
          typography.headline,
      ];

    case "subheadline":
      return [
        block.textStyle ??
          typography.subheadline,
      ];

    case "section":
      return [
        block.headingStyle ??
          typography.sectionHeading,

        block.bodyStyle ??
          typography.body,
      ];

    case "disclaimer":
      return [
        block.textStyle ??
          typography.disclaimer,
      ];

    case "page_number":
      return [
        block.textStyle ??
          typography.pageNumber,
      ];

    default:
      return [];
  }
}

// ======================================================
// 10. FONT VALIDATION
// ======================================================

function validateFonts(
  plan: FlyerDesignPlan,
  availableFonts: readonly string[],
  issues: DesignValidationIssue[],
): void {
  for (const style of Object.values(
    plan.designSystem.typography,
  )) {
    if (
      !isSupportedDesignFont(
        style.fontFamily,
        availableFonts,
      )
    ) {
      addIssue(issues, {
        code: "UNSUPPORTED_FONT",
        category: "typography",
        severity: "error",
        pageNumber: null,
        blockId: null,
        message:
          `Shared font ${style.fontFamily} is unsupported.`,
        recommendation:
          "Select a font from the supported renderer font registry.",
      });
    }
  }

  for (const page of plan.pages) {
    for (const block of page.blocks) {
      const styles = getBlockTextStyles(
        block,
        plan,
      );

      for (const style of styles) {
        if (
          !isSupportedDesignFont(
            style.fontFamily,
            availableFonts,
          )
        ) {
          addIssue(issues, {
            code: "UNSUPPORTED_FONT",
            category: "typography",
            severity: "error",
            pageNumber: page.pageNumber,
            blockId: block.id,
            message:
              `Font ${style.fontFamily} is unsupported.`,
            recommendation:
              "Use an available renderer-supported font.",
          });
        }
      }
    }
  }
}

// ======================================================
// 11. TEXT CONTRAST VALIDATION
// ======================================================

function validateContrast(
  plan: FlyerDesignPlan,
  issues: DesignValidationIssue[],
): void {
  for (const page of plan.pages) {
    for (const block of page.blocks) {
      const styles = getBlockTextStyles(
        block,
        plan,
      );

      if (styles.length === 0) {
        continue;
      }

      const background =
        block.style?.background ??
        page.background;

      const hasUnderlyingDecoration =
        page.blocks.some((candidate) => {
          if (
            candidate.type !== "decoration" ||
            candidate.zIndex > block.zIndex ||
            candidate.opacity === 0
          ) {
            return false;
          }

          return (
            getIntersectionArea(
              getBlockBounds(candidate),
              getBlockBounds(block),
            ) > GEOMETRY_TOLERANCE
          );
        });

      if (
        background.type !== "solid" ||
        hasUnderlyingDecoration
      ) {
        addIssue(issues, {
          code: "COMPLEX_BACKGROUND_CONTRAST",
          category: "readability",
          severity: "warning",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            "Text contrast cannot be fully determined from the design plan.",
          recommendation:
            "Verify the actual rendered text against its background.",
        });

        continue;
      }

      for (const style of styles) {
        const ratio = getColorContrastRatio(
          style.color,
          background.color,
        );

        if (ratio < MINIMUM_TEXT_CONTRAST) {
          addIssue(issues, {
            code: "LOW_TEXT_CONTRAST",
            category: "readability",
            severity: "error",
            pageNumber: page.pageNumber,
            blockId: block.id,
            message:
              `Text contrast is ${ratio.toFixed(2)}:1.`,
            recommendation:
              "Improve the foreground and background contrast.",
          });
        }
      }
    }
  }
}

// ======================================================
// 12. ESTIMATED TEXT MEASUREMENT
// ======================================================

function estimateTextHeight(
  text: string,
  widthMm: number,
  style: DesignTextStyle,
): number {
  const fontSizeMm =
    style.fontSize * 25.4 / 72;

  const letterSpacingMm =
    style.letterSpacing * 25.4 / 72;

  const averageCharacterWidth = Math.max(
    fontSizeMm * 0.55 + letterSpacingMm,
    fontSizeMm * 0.3,
  );

  const charactersPerLine = Math.max(
    1,
    Math.floor(
      widthMm / averageCharacterWidth,
    ),
  );

  let lineCount = 0;

  for (const paragraph of text.split(/\r?\n/)) {
    const words =
      paragraph.trim().split(/\s+/);

    let currentLength = 0;

    let paragraphLines = 1;

    for (const word of words) {
      const length = Array.from(word).length;

      if (length > charactersPerLine) {
        if (currentLength > 0) {
          paragraphLines++;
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

      if (
        nextLength > charactersPerLine
      ) {
        paragraphLines++;

        currentLength = length;
      } else {
        currentLength = nextLength;
      }
    }

    lineCount += paragraphLines;
  }

  return (
    lineCount *
    fontSizeMm *
    style.lineHeight *
    1.15
  );
}

// ======================================================
// 13. CONTENT OVERFLOW VALIDATION
// ======================================================

function validateOverflow(
  plan: FlyerDesignPlan,
  context: DesignContext,
  issues: DesignValidationIssue[],
): void {
  const sections = new Map(
    context.sections.map((section) => [
      section.sectionIndex,
      section,
    ]),
  );

  for (const page of plan.pages) {
    if (page.overflowRisk === "high") {
      addIssue(issues, {
        code: "CONTENT_OVERFLOW",
        category: "overflow",
        severity: "error",
        pageNumber: page.pageNumber,
        blockId: null,
        message:
          "The design reports high content overflow risk.",
        recommendation:
          "Resolve the content layout before rendering.",
      });
    }

    if (page.overflowRisk === "medium") {
      addIssue(issues, {
        code: "CONTENT_OVERFLOW_RISK",
        category: "overflow",
        severity: "warning",
        pageNumber: page.pageNumber,
        blockId: null,
        message:
          "The page has a potential content overflow risk.",
        recommendation:
          "Check actual text measurements during rendering.",
      });
    }

    for (const block of page.blocks) {
      const styles = getBlockTextStyles(
        block,
        plan,
      );

      if (styles.length === 0) {
        continue;
      }

      const padding = block.style?.padding;

      const borderWidth =
        block.style?.border?.width ?? 0;

      const width =
        block.position.width -
        (padding?.left ?? 0) -
        (padding?.right ?? 0) -
        borderWidth * 2;

      const height =
        block.position.height -
        (padding?.top ?? 0) -
        (padding?.bottom ?? 0) -
        borderWidth * 2;

      if (width <= 0 || height <= 0) {
        addIssue(issues, {
          code: "CONTENT_OVERFLOW",
          category: "overflow",
          severity: "error",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            "Padding and borders leave no usable text area.",
          recommendation:
            "Increase the block size or reduce its padding.",
        });

        continue;
      }

      let requiredHeight = 0;

      switch (block.type) {
        case "section": {
          const section = sections.get(
            block.sectionIndex,
          );

          if (!section) {
            continue;
          }

          requiredHeight =
            estimateTextHeight(
              section.heading,
              width,
              styles[0]!,
            ) +
            block.headingGap +
            estimateTextHeight(
              section.content,
              width,
              styles[1]!,
            );

          break;
        }

        case "product_name":
          requiredHeight = estimateTextHeight(
            context.product.productName,
            width,
            styles[0]!,
          );
          break;

        case "headline":
          requiredHeight = estimateTextHeight(
            context.product.headline,
            width,
            styles[0]!,
          );
          break;

        case "subheadline":
          requiredHeight = estimateTextHeight(
            context.product.subheadline,
            width,
            styles[0]!,
          );
          break;

        case "disclaimer":
          requiredHeight = estimateTextHeight(
            context.product.disclaimer,
            width,
            styles[0]!,
          );
          break;

        case "page_number": {
          const pageText =
            block.format === "number_of_total"
              ? `${page.pageNumber} / ${plan.pageSettings.pageCount}`
              : block.format === "page_number"
                ? `Page ${page.pageNumber}`
                : `${page.pageNumber}`;

          requiredHeight = estimateTextHeight(
            pageText,
            width,
            styles[0]!,
          );

          break;
        }

        default:
          continue;
      }

      if (
        requiredHeight >
        height + GEOMETRY_TOLERANCE
      ) {
        addIssue(issues, {
          code: "CONTENT_OVERFLOW_RISK",
          category: "overflow",
          severity: "warning",
          pageNumber: page.pageNumber,
          blockId: block.id,
          message:
            `Estimated text height is ${requiredHeight.toFixed(2)} mm, but available height is ${height.toFixed(2)} mm.`,
          recommendation:
            "Increase the text area or verify actual font measurements during rendering.",
        });
      }
    }
  }
}

// ======================================================
// 14. EMPTY PAGE VALIDATION
// ======================================================

function validateEmptyPages(
  plan: FlyerDesignPlan,
  issues: DesignValidationIssue[],
): void {
  for (const page of plan.pages) {
    const hasContent = page.blocks.some(
      (block) =>
        block.type !== "decoration" &&
        block.type !== "page_number",
    );

    if (!hasContent) {
      addIssue(issues, {
        code: "EMPTY_PAGE",
        category: "content",
        severity: "warning",
        pageNumber: page.pageNumber,
        blockId: null,
        message:
          "The page contains no medical content or image blocks.",
        recommendation:
          "Confirm whether the empty page is intentional.",
      });
    }
  }
}

// ======================================================
// 15. PROVIDER WARNING VALIDATION
// ======================================================

function validateProviderWarnings(
  plan: FlyerDesignPlan,
  issues: DesignValidationIssue[],
): void {
  for (const warning of plan.warnings) {
    addIssue(issues, {
      code:
        warning.severity === "error"
          ? "PROVIDER_REPORTED_ERROR"
          : "PROVIDER_REPORTED_WARNING",

      category: "provider",

      severity: warning.severity,

      pageNumber: warning.pageNumber,

      blockId: warning.blockId,

      message: warning.message,

      recommendation:
        "Review the issue reported by the design provider.",
    });
  }
}

// ======================================================
// 16. CREATE FINAL VALIDATION REPORT
// ======================================================

function createValidationReport(
  context: DesignContext,
  plan: FlyerDesignPlan | null,
  issues: DesignValidationIssue[],
  referencedSections: number,
  referencedAssets: number,
): DesignValidationReport {
  const errorCount = issues.filter(
    (issue) => issue.severity === "error",
  ).length;

  const warningCount = issues.filter(
    (issue) => issue.severity === "warning",
  ).length;

  const infoCount = issues.filter(
    (issue) => issue.severity === "info",
  ).length;

  const schemaValid = plan !== null;

  const canProceedToRendering =
    schemaValid && errorCount === 0;

  const status =
    !canProceedToRendering
      ? "failed"
      : warningCount > 0
        ? "passed_with_warnings"
        : "passed";

  return validateDesignValidationReport({
    projectId: context.projectId,

    draftId: context.draftId,

    generationId:
      plan?.generationId ?? null,

    status,

    schemaValid,

    canProceedToRendering,

    rendererValidationRequired: true,

    reviewRequired: true,

    issues,

    summary: {
      totalPages:
        plan?.pages.length ?? 0,

      totalBlocks:
        plan?.pages.reduce(
          (total, page) =>
            total + page.blocks.length,
          0,
        ) ?? 0,

      expectedSections:
        context.sections.length,

      referencedSections,

      expectedAssignedAssets:
        context.assets.filter(
          (asset) =>
            asset.pageNumber !== null,
        ).length,

      referencedAssets,

      errorCount,

      warningCount,

      infoCount,
    },

    validatedAt: new Date().toISOString(),
  });
}

// ======================================================
// 17. MAIN DESIGN VALIDATION FUNCTION
// ======================================================

export function validateGeneratedFlyerDesign(
  input: ValidateFlyerDesignInput,
): DesignValidationReport {
  const {
    designPlan,
    context,
    availableFonts,
  } = input;

  const issues: DesignValidationIssue[] = [];

  // First validate the provider's raw JSON.
  const parsed =
    flyerDesignPlanSchema.safeParse(
      designPlan,
    );

  if (!parsed.success) {
    for (const error of parsed.error.issues) {
      addIssue(issues, {
        code: "INVALID_DESIGN_SCHEMA",

        category: "schema",

        severity: "error",

        pageNumber: null,

        blockId: null,

        message:
          `${error.path.map(String).join(".") || "designPlan"}: ${error.message}`,

        recommendation:
          "Correct the generated JSON according to the design plan schema.",
      });
    }

    return createValidationReport(
      context,
      null,
      issues,
      0,
      0,
    );
  }

  const plan = parsed.data;

  validateSource(
    plan,
    context,
    issues,
  );

  const referencedSections =
    validateContentReferences(
      plan,
      context,
      issues,
    );

  const referencedAssets =
    validateAssetReferences(
      plan,
      context,
      issues,
    );

  validateGeometry(
    plan,
    context,
    issues,
  );

  validateFonts(
    plan,
    availableFonts,
    issues,
  );

  validateContrast(
    plan,
    issues,
  );

  validateOverflow(
    plan,
    context,
    issues,
  );

  validateEmptyPages(
    plan,
    issues,
  );

  validateProviderWarnings(
    plan,
    issues,
  );

  return createValidationReport(
    context,
    plan,
    issues,
    referencedSections,
    referencedAssets,
  );
}