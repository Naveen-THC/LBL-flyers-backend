import {
  randomUUID,
  createHash,
} from "node:crypto";

import {
  buildFlyerDesignPrompt,
} from "../prompts/flyer-design.prompt";

import {
  flyerDesignPlanSchema,
} from "../schemas/flyer-design-plan.schema";

import {
  validateGeneratedFlyerDesign,
} from "./design-validation.service";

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
  DesignContext,
} from "../types/design-context.types";

import type {
  CreativeDesignGenerationMetadata,
} from "../types/creative-design-provider.types";

import type {
  DesignGenerationMode,
  DesignSimilarityComponents,
  DesignSimilarityLevel,
  DesignSimilarityReport,
  PageDesignSimilarity,
  GenerateDesignVariationInput,
  DesignVariationErrorCode,
  DesignVariationFailureResult,
  DesignVariationResult,
} from "../types/design-variation.types";

import type {
  DesignValidationReport,
} from "../schemas/design-validation.schema";

// ======================================================
// 1. SIMILARITY CONFIGURATION
// ======================================================

export const DESIGN_SIMILARITY_WEIGHTS = {
  layout: 35,
  colorPalette: 10,
  typography: 15,
  background: 10,
  imagePlacement: 20,
  decoration: 10,
} as const;

export const DESIGN_SIMILARITY_THRESHOLDS = {
  highlySimilar: 85,
  moderatelySimilar: 65,
  minimumLayoutDifference: 15,
} as const;

// ======================================================
// 2. COMMON UTILITIES
// ======================================================

function clamp(
  value: number,
  minimum = 0,
  maximum = 100,
): number {
  return Math.min(
    maximum,
    Math.max(minimum, value),
  );
}

function roundScore(value: number): number {
  return Math.round(clamp(value) * 100) / 100;
}

function average(
  values: readonly number[],
  fallback = 100,
): number {
  if (values.length === 0) {
    return fallback;
  }

  return (
    values.reduce(
      (total, value) => total + value,
      0,
    ) / values.length
  );
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value
      .map(stableSerialize)
      .join(",")}]`;
  }

  if (
    value !== null &&
    typeof value === "object"
  ) {
    const record =
      value as Record<string, unknown>;

    return `{${Object.keys(record)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${stableSerialize(
            record[key],
          )}`,
      )
      .join(",")}}`;
  }

  return JSON.stringify(value) ?? "null";
}

// ======================================================
// 3. GENERATION IDENTIFIERS
// ======================================================

export function createDesignGenerationId(): string {
  return randomUUID();
}

export function createDesignVariationSeed(): string {
  return randomUUID();
}

// ======================================================
// 4. DESIGN FINGERPRINT
// Excludes generation metadata and descriptive text.
// ======================================================

export function createVisualDesignFingerprint(
  plan: FlyerDesignPlan,
): string {
  const visualData = {
    pageSettings: plan.pageSettings,

    designSystem: plan.designSystem,

    pages: plan.pages.map((page) => ({
      pageNumber: page.pageNumber,

      widthMm: page.widthMm,

      heightMm: page.heightMm,

      background: page.background,

      blocks: page.blocks.map((block) => {
        const {
          id: _id,
          ...visualProperties
        } = block;

        return visualProperties;
      }),
    })),
  };

  return createHash("sha256")
    .update(stableSerialize(visualData))
    .digest("hex");
}

// ======================================================
// 5. BLOCK IDENTITY
// Match content references instead of generated IDs.
// ======================================================

function getBlockIdentity(
  block: DesignBlock,
): string {
  switch (block.type) {
    case "section":
      return `section:${block.sectionIndex}`;

    case "image":
      return `image:${block.assetId}`;

    case "decoration":
      return `decoration:${block.shape}`;

    default:
      return block.type;
  }
}

// ======================================================
// 6. NORMALIZED BLOCK GEOMETRY
// ======================================================

function getNormalizedPosition(
  block: DesignBlock,
  page: FlyerPageDesign,
) {
  return {
    x: block.position.x / page.widthMm,

    y: block.position.y / page.heightMm,

    width:
      block.position.width / page.widthMm,

    height:
      block.position.height / page.heightMm,
  };
}

// ======================================================
// 7. BLOCK POSITION SIMILARITY
// ======================================================

function compareBlockPosition(
  first: DesignBlock,
  firstPage: FlyerPageDesign,
  second: DesignBlock,
  secondPage: FlyerPageDesign,
): number {
  const a = getNormalizedPosition(
    first,
    firstPage,
  );

  const b = getNormalizedPosition(
    second,
    secondPage,
  );

  const difference = average([
    Math.abs(a.x - b.x),
    Math.abs(a.y - b.y),
    Math.abs(a.width - b.width),
    Math.abs(a.height - b.height),
  ]);

  const rotationDifference =
    Math.abs(first.rotation - second.rotation) %
    360;

  const normalizedRotationDifference =
    Math.min(
      rotationDifference,
      360 - rotationDifference,
    ) / 180;

  return roundScore(
    100 -
      difference * 200 -
      normalizedRotationDifference * 10,
  );
}

// ======================================================
// 8. MATCH AND COMPARE BLOCKS
// ======================================================

interface MatchedBlockPair {
  first: DesignBlock;

  second: DesignBlock;

  positionSimilarity: number;
}

function matchBlocks(
  firstBlocks: DesignBlock[],
  firstPage: FlyerPageDesign,
  secondBlocks: DesignBlock[],
  secondPage: FlyerPageDesign,
): MatchedBlockPair[] {
  const usedIndexes = new Set<number>();

  const matches: MatchedBlockPair[] = [];

  for (const firstBlock of firstBlocks) {
    let bestIndex = -1;

    let bestScore = -1;

    for (
      let index = 0;
      index < secondBlocks.length;
      index++
    ) {
      if (usedIndexes.has(index)) {
        continue;
      }

      const secondBlock =
        secondBlocks[index]!;

      if (
        getBlockIdentity(firstBlock) !==
        getBlockIdentity(secondBlock)
      ) {
        continue;
      }

      const score = compareBlockPosition(
        firstBlock,
        firstPage,
        secondBlock,
        secondPage,
      );

      if (score > bestScore) {
        bestScore = score;

        bestIndex = index;
      }
    }

    if (bestIndex >= 0) {
      usedIndexes.add(bestIndex);

      matches.push({
        first: firstBlock,

        second: secondBlocks[bestIndex]!,

        positionSimilarity: bestScore,
      });
    }
  }

  return matches;
}

function compareBlockGroups(
  firstBlocks: DesignBlock[],
  firstPage: FlyerPageDesign,
  secondBlocks: DesignBlock[],
  secondPage: FlyerPageDesign,
): number {
  const total = Math.max(
    firstBlocks.length,
    secondBlocks.length,
  );

  if (total === 0) {
    return 100;
  }

  const matches = matchBlocks(
    firstBlocks,
    firstPage,
    secondBlocks,
    secondPage,
  );

  const score = matches.reduce(
    (sum, match) =>
      sum + match.positionSimilarity,
    0,
  );

  return roundScore(score / total);
}

// ======================================================
// 9. COLOR SIMILARITY
// ======================================================

function compareColors(
  first: string,
  second: string,
): number {
  const a = first.replace("#", "");

  const b = second.replace("#", "");

  const channels = [0, 2, 4].map(
    (offset) =>
      Math.abs(
        parseInt(
          a.substring(offset, offset + 2),
          16,
        ) -
          parseInt(
            b.substring(offset, offset + 2),
            16,
          ),
      ),
  );

  const distance = Math.sqrt(
    channels.reduce(
      (sum, channel) =>
        sum + channel * channel,
      0,
    ),
  );

  const maximumDistance =
    Math.sqrt(3 * 255 * 255);

  return roundScore(
    100 * (1 - distance / maximumDistance),
  );
}

function compareColorPalettes(
  first: FlyerDesignPlan,
  second: FlyerDesignPlan,
): number {
  const a = first.designSystem.colorPalette;

  const b = second.designSystem.colorPalette;

  const keys = [
    "primary",
    "secondary",
    "accent",
    "background",
    "surface",
    "text",
    "mutedText",
    "border",
  ] as const;

  return roundScore(
    average(
      keys.map((key) =>
        compareColors(a[key], b[key]),
      ),
    ),
  );
}

// ======================================================
// 10. TYPOGRAPHY SIMILARITY
// ======================================================

function compareTextStyles(
  first: DesignTextStyle,
  second: DesignTextStyle,
): number {
  const fontSimilarity =
    first.fontFamily.toLowerCase() ===
    second.fontFamily.toLowerCase()
      ? 100
      : 0;

  const sizeSimilarity =
    100 *
    (
      Math.min(
        first.fontSize,
        second.fontSize,
      ) /
      Math.max(
        first.fontSize,
        second.fontSize,
      )
    );

  const weightSimilarity =
    100 -
    (
      Math.abs(
        first.fontWeight -
          second.fontWeight,
      ) /
      800
    ) *
      100;

  const alignmentSimilarity =
    first.textAlign === second.textAlign
      ? 100
      : 0;

  const colorSimilarity = compareColors(
    first.color,
    second.color,
  );

  return roundScore(
    fontSimilarity * 0.35 +
      sizeSimilarity * 0.25 +
      weightSimilarity * 0.15 +
      alignmentSimilarity * 0.15 +
      colorSimilarity * 0.1,
  );
}

function getEffectiveTextStyles(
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

function compareTypography(
  first: FlyerDesignPlan,
  second: FlyerDesignPlan,
): number {
  const scores: number[] = [];

  for (const firstPage of first.pages) {
    const secondPage = second.pages.find(
      (page) =>
        page.pageNumber ===
        firstPage.pageNumber,
    );

    if (!secondPage) {
      continue;
    }

    const matches = matchBlocks(
      firstPage.blocks.filter(
        (block) =>
          getEffectiveTextStyles(
            block,
            first,
          ).length > 0,
      ),

      firstPage,

      secondPage.blocks.filter(
        (block) =>
          getEffectiveTextStyles(
            block,
            second,
          ).length > 0,
      ),

      secondPage,
    );

    for (const match of matches) {
      const a = getEffectiveTextStyles(
        match.first,
        first,
      );

      const b = getEffectiveTextStyles(
        match.second,
        second,
      );

      a.forEach((style, index) => {
        const otherStyle = b[index];

        if (otherStyle) {
          scores.push(
            compareTextStyles(
              style,
              otherStyle,
            ),
          );
        }
      });
    }
  }

  return roundScore(average(scores));
}

// ======================================================
// 11. BACKGROUND SIMILARITY
// ======================================================

function compareBackgrounds(
  first: DesignBackground,
  second: DesignBackground,
): number {
  if (
    stableSerialize(first) ===
    stableSerialize(second)
  ) {
    return 100;
  }

  if (first.type !== second.type) {
    return 0;
  }

  if (
    first.type === "solid" &&
    second.type === "solid"
  ) {
    return compareColors(
      first.color,
      second.color,
    );
  }

  if (
    first.type === "gradient" &&
    second.type === "gradient"
  ) {
    const a = first.gradient;

    const b = second.gradient;

    const total = Math.max(
      a.stops.length,
      b.stops.length,
    );

    let score = 0;

    for (
      let index = 0;
      index < total;
      index++
    ) {
      const firstStop = a.stops[index];

      const secondStop = b.stops[index];

      if (!firstStop || !secondStop) {
        continue;
      }

      score += average([
        compareColors(
          firstStop.color,
          secondStop.color,
        ),

        100 -
          Math.abs(
            firstStop.position -
              secondStop.position,
          ),

        100 -
          Math.abs(
            firstStop.opacity -
              secondStop.opacity,
          ) *
            100,
      ]);
    }

    const gradientTypeSimilarity =
      a.type === b.type ? 100 : 0;

    const angleDifference =
      Math.abs(a.angle - b.angle) % 360;

    const angleSimilarity =
      100 -
      (
        Math.min(
          angleDifference,
          360 - angleDifference,
        ) /
        180
      ) *
        100;

    return roundScore(
      (score / total) * 0.7 +
        gradientTypeSimilarity * 0.15 +
        angleSimilarity * 0.15,
    );
  }

  if (
    first.type === "image" &&
    second.type === "image"
  ) {
    return roundScore(
      average([
        first.assetId === second.assetId
          ? 100
          : 0,

        first.objectFit === second.objectFit
          ? 100
          : 0,

        100 -
          Math.abs(
            first.positionX -
              second.positionX,
          ),

        100 -
          Math.abs(
            first.positionY -
              second.positionY,
          ),

        100 -
          Math.abs(
            first.opacity - second.opacity,
          ) *
            100,
      ]),
    );
  }

  return 0;
}

// ======================================================
// 12. DECORATION SIMILARITY
// ======================================================

function compareDecorations(
  firstPage: FlyerPageDesign,
  secondPage: FlyerPageDesign,
): number {
  const firstBlocks =
    firstPage.blocks.filter(
      (block) =>
        block.type === "decoration" &&
        block.opacity > 0,
    );

  const secondBlocks =
    secondPage.blocks.filter(
      (block) =>
        block.type === "decoration" &&
        block.opacity > 0,
    );

  const total = Math.max(
    firstBlocks.length,
    secondBlocks.length,
  );

  if (total === 0) {
    return 100;
  }

  const matches = matchBlocks(
    firstBlocks,
    firstPage,
    secondBlocks,
    secondPage,
  );

  let score = 0;

  for (const match of matches) {
    if (
      match.first.type !== "decoration" ||
      match.second.type !== "decoration"
    ) {
      continue;
    }

    score += average([
      match.positionSimilarity,

      compareBackgrounds(
        match.first.fill,
        match.second.fill,
      ),

      100 -
        Math.abs(
          match.first.opacity -
            match.second.opacity,
        ) *
          100,
    ]);
  }

  return roundScore(score / total);
}

// ======================================================
// 13. PAGE-WISE SIMILARITY
// ======================================================

function comparePages(
  first: FlyerPageDesign,
  second: FlyerPageDesign,
): PageDesignSimilarity {
  const firstContent =
    first.blocks.filter(
      (block) =>
        block.type !== "decoration" &&
        block.type !== "image" &&
        block.type !== "page_number",
    );

  const secondContent =
    second.blocks.filter(
      (block) =>
        block.type !== "decoration" &&
        block.type !== "image" &&
        block.type !== "page_number",
    );

  const firstImages = first.blocks.filter(
    (block) => block.type === "image",
  );

  const secondImages = second.blocks.filter(
    (block) => block.type === "image",
  );

  return {
    pageNumber: first.pageNumber,

    layoutSimilarity: compareBlockGroups(
      firstContent,
      first,
      secondContent,
      second,
    ),

    imagePlacementSimilarity:
      firstImages.length === 0 &&
      secondImages.length === 0
        ? null
        : compareBlockGroups(
            firstImages,
            first,
            secondImages,
            second,
          ),

    backgroundSimilarity:
      compareBackgrounds(
        first.background,
        second.background,
      ),

    decorationSimilarity:
      compareDecorations(first, second),
  };
}

// ======================================================
// 14. SOURCE COMPATIBILITY
// ======================================================

function hasMatchingSource(
  first: FlyerDesignPlan,
  second: FlyerDesignPlan,
): boolean {
  return (
    first.projectId === second.projectId &&
    first.draftId === second.draftId &&
    first.sourceFingerprint ===
      second.sourceFingerprint &&
    first.sourceDraftUpdatedAt ===
      second.sourceDraftUpdatedAt &&
    first.pageSettings.pageCount ===
      second.pageSettings.pageCount &&
    first.pageSettings.pageFormat ===
      second.pageSettings.pageFormat &&
    first.pageSettings.orientation ===
      second.pageSettings.orientation
  );
}

// ======================================================
// 15. COMPLETE DESIGN COMPARISON
// ======================================================

export function compareFlyerDesigns(
  previousDesign: FlyerDesignPlan,
  currentDesign: FlyerDesignPlan,
): DesignSimilarityReport {
  if (
    !hasMatchingSource(
      previousDesign,
      currentDesign,
    )
  ) {
    throw new Error(
      "Only designs belonging to the same source draft can be compared.",
    );
  }

  const pages: PageDesignSimilarity[] =
    previousDesign.pages.map(
      (previousPage) => {
        const currentPage =
          currentDesign.pages.find(
            (page) =>
              page.pageNumber ===
              previousPage.pageNumber,
          );

        if (!currentPage) {
          throw new Error(
            "The designs have incompatible page structures.",
          );
        }

        return comparePages(
          previousPage,
          currentPage,
        );
      },
    );

  const imageScores = pages
    .map(
      (page) =>
        page.imagePlacementSimilarity,
    )
    .filter(
      (score): score is number =>
        score !== null,
    );

  const components: DesignSimilarityComponents =
    {
      layout: roundScore(
        average(
          pages.map(
            (page) =>
              page.layoutSimilarity,
          ),
        ),
      ),

      colorPalette: compareColorPalettes(
        previousDesign,
        currentDesign,
      ),

      typography: compareTypography(
        previousDesign,
        currentDesign,
      ),

      background: roundScore(
        average(
          pages.map(
            (page) =>
              page.backgroundSimilarity,
          ),
        ),
      ),

      imagePlacement: roundScore(
        average(imageScores),
      ),

      decoration: roundScore(
        average(
          pages.map(
            (page) =>
              page.decorationSimilarity,
          ),
        ),
      ),
    };

  let weightedScore = 0;

  let totalWeight = 0;

  const keys = Object.keys(
    DESIGN_SIMILARITY_WEIGHTS,
  ) as Array<
    keyof DesignSimilarityComponents
  >;

  for (const key of keys) {
    if (
      key === "imagePlacement" &&
      imageScores.length === 0
    ) {
      continue;
    }

    const weight =
      DESIGN_SIMILARITY_WEIGHTS[key];

    weightedScore +=
      components[key] * weight;

    totalWeight += weight;
  }

  const identical =
    createVisualDesignFingerprint(
      previousDesign,
    ) ===
    createVisualDesignFingerprint(
      currentDesign,
    );

  const overallSimilarity = identical
    ? 100
    : roundScore(
        weightedScore / totalWeight,
      );

  let similarityLevel: DesignSimilarityLevel;

  if (identical) {
    similarityLevel = "identical";
  } else if (
    overallSimilarity >=
    DESIGN_SIMILARITY_THRESHOLDS.highlySimilar
  ) {
    similarityLevel = "highly_similar";
  } else if (
    overallSimilarity >=
    DESIGN_SIMILARITY_THRESHOLDS.moderatelySimilar
  ) {
    similarityLevel =
      "moderately_similar";
  } else {
    similarityLevel = "distinct";
  }

  const layoutDifference =
    100 - components.layout;

  const imagePlacementDifference =
    imageScores.length > 0
      ? 100 - components.imagePlacement
      : 0;

  const meaningfulVariation =
    !identical &&
    overallSimilarity <
      DESIGN_SIMILARITY_THRESHOLDS.highlySimilar &&
    (
      layoutDifference >=
        DESIGN_SIMILARITY_THRESHOLDS.minimumLayoutDifference ||
      imagePlacementDifference >=
        DESIGN_SIMILARITY_THRESHOLDS.minimumLayoutDifference
    );

  const recommendations: string[] = [];

  if (identical) {
    recommendations.push(
      "The visual design properties are identical to the previous design.",
    );
  }

  if (
    components.layout >= 85
  ) {
    recommendations.push(
      "Explore a different spatial composition and content arrangement.",
    );
  }

  if (
    imageScores.length > 0 &&
    components.imagePlacement >= 85
  ) {
    recommendations.push(
      "Explore a different arrangement of the uploaded images.",
    );
  }

  if (components.typography >= 90) {
    recommendations.push(
      "Consider a different typography hierarchy while preserving readability.",
    );
  }

  if (components.background >= 90) {
    recommendations.push(
      "Consider a different background treatment when compatible with brand guidelines.",
    );
  }

  return {
    previousGenerationId:
      previousDesign.generationId,

    currentGenerationId:
      currentDesign.generationId,

    overallSimilarity,

    similarityLevel,

    components,

    pages,

    meaningfulVariation,

    recommendations,

    comparedAt: new Date().toISOString(),
  };
}

// ======================================================
// 16. PREVIOUS DESIGN SUMMARY
// Maximum length: 5000 characters.
// ======================================================

export function buildPreviousDesignSummary(
  plan: FlyerDesignPlan,
): string {
  const palette =
    plan.designSystem.colorPalette;

  const typography =
    plan.designSystem.typography;

  const header = [
    `Previous concept: ${plan.concept.name}`,

    `Visual style: ${plan.concept.visualStyle}`,

    `Primary color: ${palette.primary}`,

    `Secondary color: ${palette.secondary}`,

    `Accent color: ${palette.accent}`,

    `Background color: ${palette.background}`,

    `Headline font: ${typography.headline.fontFamily}`,

    `Body font: ${typography.body.fontFamily}`,

    `Headline size: ${typography.headline.fontSize} pt`,

    `Body size: ${typography.body.fontSize} pt`,
  ].join("\n");

  const pageSummaries = plan.pages.map(
    (page) => {
      const blocks = page.blocks
        .filter(
          (block) =>
            block.type !== "page_number",
        )
        .map((block) => {
          const position =
            getNormalizedPosition(
              block,
              page,
            );

          return [
            getBlockIdentity(block),

            `x=${Math.round(position.x * 100)}%`,

            `y=${Math.round(position.y * 100)}%`,

            `w=${Math.round(position.width * 100)}%`,

            `h=${Math.round(position.height * 100)}%`,
          ].join(" ");
        });

      return [
        `Page ${page.pageNumber}:`,

        `Background: ${page.background.type}`,

        `Elements: ${page.blocks.length}`,

        ...blocks,
      ].join("\n");
    },
  );

  const footer = [
    "Create a meaningfully different composition.",

    "Preserve medical content, uploaded assets and page settings.",

    "Respect brand requirements and readability.",

    "Do not rely only on changing colors.",
  ].join("\n");

  const availableLength =
    5000 -
    header.length -
    footer.length -
    4;

  const pageBudget = Math.max(
    0,
    Math.floor(
      availableLength /
        Math.max(pageSummaries.length, 1),
    ) - 2,
  );

  const body = pageSummaries
    .map((summary) =>
      summary.slice(0, pageBudget),
    )
    .join("\n\n");

  return [
    header,
    body,
    footer,
  ].join("\n\n").slice(0, 5000);
}

// ======================================================
// 17. PREVIOUS DESIGN CONTEXT VALIDATION
// ======================================================

function matchesCurrentContext(
  plan: FlyerDesignPlan,
  context: DesignContext,
): boolean {
  return (
    plan.projectId === context.projectId &&
    plan.draftId === context.draftId &&
    plan.sourceFingerprint ===
      context.sourceFingerprint &&
    plan.sourceDraftUpdatedAt ===
      context.sourceDraftUpdatedAt &&
    plan.pageSettings.pageCount ===
      context.pageSettings.pageCount &&
    plan.pageSettings.pageFormat ===
      context.pageSettings.pageFormat &&
    plan.pageSettings.orientation ===
      context.pageSettings.orientation
  );
}

// ======================================================
// 18. FAILURE RESULT HELPER
// ======================================================

function createFailure(
  mode: DesignGenerationMode,

  generationId: string,

  code: DesignVariationErrorCode,

  message: string,

  retryable = false,

  metadata:
    | CreativeDesignGenerationMetadata
    | null = null,

  validation:
    | DesignValidationReport
    | null = null,
): DesignVariationFailureResult {
  return {
    success: false,

    mode,

    generationId,

    error: {
      code,
      message,
      retryable,
    },

    metadata,

    validation,
  };
}

// ======================================================
// 19. MAIN DESIGN VARIATION ENGINE
// ======================================================

export async function generateDesignVariation(
  input: GenerateDesignVariationInput,
): Promise<DesignVariationResult> {
  const {
    context,
    provider,
    availableFonts,
    signal,
  } = input;

  const mode: DesignGenerationMode =
    input.previousDesign
      ? "regenerate"
      : "generate";

  const generationId =
    createDesignGenerationId();

  const variationSeed =
    createDesignVariationSeed();

  let metadata:
    | CreativeDesignGenerationMetadata
    | null = null;

  let previousDesign:
    | FlyerDesignPlan
    | undefined;

  // ----------------------------------------------------
  // A. Cancellation and input validation
  // ----------------------------------------------------

  if (signal?.aborted) {
    return createFailure(
      mode,
      generationId,
      "CANCELLED",
      "Design generation was cancelled.",
    );
  }

  if (
    !context?.projectId ||
    !context.draftId ||
    !context.sourceFingerprint ||
    !context.pages?.length ||
    !context.pageSettings ||
    !context.contentFit ||
    !Array.isArray(context.sections) ||
    !Array.isArray(context.assets)
  ) {
    return createFailure(
      mode,
      generationId,
      "INVALID_CONTEXT",
      "A valid design context is required.",
    );
  }

  if (
    !provider ||
    typeof provider.generate !== "function" ||
    !provider.info
  ) {
    return createFailure(
      mode,
      generationId,
      "PROVIDER_UNAVAILABLE",
      "A valid creative design provider is required.",
    );
  }

  if (
    !Array.isArray(availableFonts) ||
    availableFonts.length === 0
  ) {
    return createFailure(
      mode,
      generationId,
      "INVALID_CONTEXT",
      "A supported font registry is required.",
    );
  }

  // ----------------------------------------------------
  // B. Prevent generation with omitted source content
  // ----------------------------------------------------

  if (context.contentFit.overflowDetected) {
    return createFailure(
      mode,
      generationId,
      "CONTENT_OVERFLOW",
      "Resolve omitted source content before generating a design.",
    );
  }

  // ----------------------------------------------------
  // C. Validate previous design
  // ----------------------------------------------------

  if (input.previousDesign) {
    const parsedPrevious =
      flyerDesignPlanSchema.safeParse(
        input.previousDesign,
      );

    if (!parsedPrevious.success) {
      return createFailure(
        mode,
        generationId,
        "INVALID_PREVIOUS_DESIGN",
        "The previous design has an invalid structure.",
      );
    }

    previousDesign = parsedPrevious.data;

    if (
      !matchesCurrentContext(
        previousDesign,
        context,
      )
    ) {
      return createFailure(
        mode,
        generationId,
        "SOURCE_CHANGED",
        "The source content or assets have changed. Generate a new design from the latest draft.",
      );
    }
  }

  // ----------------------------------------------------
  // D. Prepare variation prompt
  // ----------------------------------------------------

  const previousDesignSummary =
    previousDesign
      ? buildPreviousDesignSummary(
          previousDesign,
        )
      : undefined;

  let prompt: ReturnType<
    typeof buildFlyerDesignPrompt
  >;

  try {
    prompt = buildFlyerDesignPrompt(
      context,
      {
        generationId,

        variationSeed,

        availableFonts,

        previousDesignSummary,
      },
    );
  } catch {
    return createFailure(
      mode,
      generationId,
      "INVALID_PROMPT",
      "Unable to prepare the creative design prompt.",
    );
  }

  // ----------------------------------------------------
  // E. Execute the selected provider
  // No automatic retries or provider fallback.
  // ----------------------------------------------------

  try {
    if (signal?.aborted) {
      return createFailure(
        mode,
        generationId,
        "CANCELLED",
        "Design generation was cancelled.",
      );
    }

    const providerResult =
      await provider.generate({
        context,

        prompt,

        generationId,

        variationSeed,

        mode,

        availableFonts,

        previousDesignSummary,

        signal,
      });

    metadata = providerResult.metadata;

    if (!providerResult.success) {
      return createFailure(
        mode,
        generationId,
        providerResult.error.code,
        providerResult.error.message,
        providerResult.error.retryable,
        metadata,
      );
    }

    if (signal?.aborted) {
      return createFailure(
        mode,
        generationId,
        "CANCELLED",
        "Design generation was cancelled.",
        false,
        metadata,
      );
    }

    // --------------------------------------------------
    // F. Verify provider metadata
    // --------------------------------------------------

    if (
      !metadata ||
      metadata.generationId !== generationId ||
      metadata.variationSeed !== variationSeed ||
      metadata.providerId !== provider.info.id ||
      metadata.providerVersion !==
        provider.info.version ||
      metadata.promptVersion !== prompt.version ||
      metadata.planningMethod !==
        provider.info.planningMethod
    ) {
      return createFailure(
        mode,
        generationId,
        "INVALID_GENERATION_METADATA",
        "The provider returned incompatible generation metadata.",
        false,
        metadata,
      );
    }

    // --------------------------------------------------
    // G. Validate generated design
    // --------------------------------------------------

    const validation =
      validateGeneratedFlyerDesign({
        designPlan: providerResult.designPlan,

        context,

        availableFonts,
      });

    if (
      !validation.canProceedToRendering
    ) {
      return createFailure(
        mode,
        generationId,
        "DESIGN_VALIDATION_FAILED",
        "The generated design did not pass validation.",
        false,
        metadata,
        validation,
      );
    }

    const parsedDesign =
      flyerDesignPlanSchema.safeParse(
        providerResult.designPlan,
      );

    if (!parsedDesign.success) {
      return createFailure(
        mode,
        generationId,
        "INVALID_PROVIDER_RESPONSE",
        "The generated design has an invalid structure.",
        false,
        metadata,
        validation,
      );
    }

    let designPlan = parsedDesign.data;

    if (
      designPlan.generationId !==
        generationId ||
      designPlan.variationSeed !==
        variationSeed ||
      designPlan.planningMethod !==
        provider.info.planningMethod
    ) {
      return createFailure(
        mode,
        generationId,
        "INVALID_PROVIDER_RESPONSE",
        "The generated design does not match the generation request.",
        false,
        metadata,
        validation,
      );
    }

    // --------------------------------------------------
    // H. Compare with previous design
    // --------------------------------------------------

    const similarity = previousDesign
      ? compareFlyerDesigns(
          previousDesign,
          designPlan,
        )
      : null;

    if (
      similarity &&
      !similarity.meaningfulVariation
    ) {
      const similarityWarning = {
        code: "design_similarity" as const,

        severity: "warning" as const,

        pageNumber: null,

        blockId: null,

        message:
          `The new design has an estimated similarity score of ${similarity.overallSimilarity}%. Meaningful visual variation was not detected.`,
      };

      if (designPlan.warnings.length < 1000) {
        designPlan =
          flyerDesignPlanSchema.parse({
            ...designPlan,

            warnings: [
              ...designPlan.warnings,
              similarityWarning,
            ],
          });
      }
    }

    // --------------------------------------------------
    // I. Final validation
    // Includes any new similarity warning.
    // --------------------------------------------------

    const finalValidation =
      validateGeneratedFlyerDesign({
        designPlan,

        context,

        availableFonts,
      });

    if (
      !finalValidation.canProceedToRendering
    ) {
      return createFailure(
        mode,
        generationId,
        "DESIGN_VALIDATION_FAILED",
        "The final design did not pass validation.",
        false,
        metadata,
        finalValidation,
      );
    }

    if (signal?.aborted) {
      return createFailure(
        mode,
        generationId,
        "CANCELLED",
        "Design generation was cancelled.",
        false,
        metadata,
        finalValidation,
      );
    }

    // --------------------------------------------------
    // J. Return validated result
    // --------------------------------------------------

    return {
      success: true,

      mode,

      designPlan,

      metadata,

      validation: finalValidation,

      similarity,

      reviewRequired: true,
    };
  } catch {
    return createFailure(
      mode,
      generationId,
      "GENERATION_FAILED",
      "Unable to complete creative design generation.",
      false,
      metadata,
    );
  }
}