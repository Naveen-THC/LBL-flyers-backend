import { AppError } from "../../../shared/errors";

import {
  designColorSchema,
  designFontFamilySchema,
  validateDesignSystem,
} from "../schemas/design-system.schema";

import type {
  DesignSystem,
  DesignColorPalette,
  DesignTextStyle,
  DesignMargins,
  DesignSpacing,
  DesignBackground,
  DesignImageStyle,
} from "../schemas/design-system.schema";

import type {
  PageDimensions,
} from "./page-dimension.service";


// ======================================================
// 1. TYPES
// ======================================================

export interface RGBColor {
  red: number;
  green: number;
  blue: number;
}

export interface FallbackDesignOptions {
  colorPalette?: Partial<DesignColorPalette>;

  fontFamily?: string;

  margins?: DesignMargins;

  spacing?: DesignSpacing;

  background?: DesignBackground;

  imageStyle?: DesignImageStyle;
}


// ======================================================
// 2. FALLBACK VALUES
// Used only when no creative design values are supplied.
// ======================================================

const DEFAULT_PALETTE: DesignColorPalette = {
  primary: "#174A72",
  secondary: "#247BA0",
  accent: "#168A80",
  background: "#FFFFFF",
  surface: "#F0F5F9",
  text: "#172B3A",
  mutedText: "#526474",
  border: "#D5E0E8",
  additionalColors: [],
};

const DEFAULT_FONT = "Arial";

const DEFAULT_CONTRAST_RATIO = 4.5;


// ======================================================
// 3. COMMON NUMERIC UTILITIES
// ======================================================

export function clampDesignValue(
  value: number,
  minimum: number,
  maximum: number,
): number {
  if (
    !Number.isFinite(value) ||
    !Number.isFinite(minimum) ||
    !Number.isFinite(maximum) ||
    minimum > maximum
  ) {
    throw new AppError(
      "Invalid design value or range.",
      400,
    );
  }

  return Math.min(
    Math.max(value, minimum),
    maximum,
  );
}

export function roundDesignValue(
  value: number,
  precision = 2,
): number {
  if (
    !Number.isFinite(value) ||
    !Number.isInteger(precision) ||
    precision < 0 ||
    precision > 6
  ) {
    throw new AppError(
      "Invalid design rounding parameters.",
      400,
    );
  }

  const multiplier = 10 ** precision;

  return (
    Math.round(value * multiplier) /
    multiplier
  );
}

function ensureValidDimensions(
  dimensions: PageDimensions,
): void {
  if (
    !Number.isFinite(dimensions.widthMm) ||
    !Number.isFinite(dimensions.heightMm) ||
    dimensions.widthMm <= 0 ||
    dimensions.heightMm <= 0
  ) {
    throw new AppError(
      "Invalid page dimensions.",
      400,
    );
  }
}


// ======================================================
// 4. COLOR NORMALIZATION
// ======================================================

export function normalizeDesignColor(
  color: string,
): string {
  const result = designColorSchema.safeParse(
    color.trim(),
  );

  if (!result.success) {
    throw new AppError(
      `Invalid design color: ${color}`,
      400,
    );
  }

  return result.data.toUpperCase();
}


// ======================================================
// 5. HEX TO RGB
// ======================================================

export function hexToRgb(
  color: string,
): RGBColor {
  const normalized = normalizeDesignColor(
    color,
  ).slice(1);

  return {
    red: Number.parseInt(
      normalized.slice(0, 2),
      16,
    ),

    green: Number.parseInt(
      normalized.slice(2, 4),
      16,
    ),

    blue: Number.parseInt(
      normalized.slice(4, 6),
      16,
    ),
  };
}


// ======================================================
// 6. RGB TO HEX
// ======================================================

export function rgbToHex(
  color: RGBColor,
): string {
  const channels = [
    color.red,
    color.green,
    color.blue,
  ];

  if (
    channels.some(
      (value) =>
        !Number.isFinite(value) ||
        value < 0 ||
        value > 255,
    )
  ) {
    throw new AppError(
      "RGB values must be between 0 and 255.",
      400,
    );
  }

  const hex = channels
    .map((value) =>
      Math.round(value)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

  return `#${hex.toUpperCase()}`;
}


// ======================================================
// 7. RELATIVE COLOR LUMINANCE
// Uses the sRGB relative luminance formula.
// ======================================================

function linearizeColorChannel(
  value: number,
): number {
  const channel = value / 255;

  return channel <= 0.04045
    ? channel / 12.92
    : Math.pow(
        (channel + 0.055) / 1.055,
        2.4,
      );
}

export function getColorLuminance(
  color: string,
): number {
  const rgb = hexToRgb(color);

  const red = linearizeColorChannel(
    rgb.red,
  );

  const green = linearizeColorChannel(
    rgb.green,
  );

  const blue = linearizeColorChannel(
    rgb.blue,
  );

  return (
    0.2126 * red +
    0.7152 * green +
    0.0722 * blue
  );
}


// ======================================================
// 8. COLOR CONTRAST RATIO
// ======================================================

export function getColorContrastRatio(
  foreground: string,
  background: string,
): number {
  const foregroundLuminance =
    getColorLuminance(foreground);

  const backgroundLuminance =
    getColorLuminance(background);

  const lighter = Math.max(
    foregroundLuminance,
    backgroundLuminance,
  );

  const darker = Math.min(
    foregroundLuminance,
    backgroundLuminance,
  );

  return (
    (lighter + 0.05) /
    (darker + 0.05)
  );
}


// ======================================================
// 9. CHECK TEXT COLOR CONTRAST
// ======================================================

export function hasReadableContrast(
  foreground: string,
  background: string,
  minimumRatio = DEFAULT_CONTRAST_RATIO,
): boolean {
  if (
    !Number.isFinite(minimumRatio) ||
    minimumRatio < 1 ||
    minimumRatio > 21
  ) {
    throw new AppError(
      "Contrast ratio must be between 1 and 21.",
      400,
    );
  }

  return (
    getColorContrastRatio(
      foreground,
      background,
    ) >= minimumRatio
  );
}


// ======================================================
// 10. SELECT READABLE TEXT COLOR
// Preserve the preferred color whenever possible.
// ======================================================

export function resolveReadableTextColor(
  preferredColor: string,
  backgroundColor: string,
  minimumRatio = DEFAULT_CONTRAST_RATIO,
): string {
  const preferred = normalizeDesignColor(
    preferredColor,
  );

  const background = normalizeDesignColor(
    backgroundColor,
  );

  if (
    hasReadableContrast(
      preferred,
      background,
      minimumRatio,
    )
  ) {
    return preferred;
  }

  const black = "#000000";

  const white = "#FFFFFF";

  const blackContrast =
    getColorContrastRatio(
      black,
      background,
    );

  const whiteContrast =
    getColorContrastRatio(
      white,
      background,
    );

  const bestColor =
    blackContrast >= whiteContrast
      ? black
      : white;

  if (
    !hasReadableContrast(
      bestColor,
      background,
      minimumRatio,
    )
  ) {
    throw new AppError(
      "The requested contrast ratio cannot be achieved against this background.",
      400,
    );
  }

  return bestColor;
}


// ======================================================
// 11. COLOR BLENDING
// Ratio 0 = first color.
// Ratio 1 = second color.
// ======================================================

export function blendDesignColors(
  firstColor: string,
  secondColor: string,
  ratio: number,
): string {
  if (
    !Number.isFinite(ratio) ||
    ratio < 0 ||
    ratio > 1
  ) {
    throw new AppError(
      "Color blending ratio must be between 0 and 1.",
      400,
    );
  }

  const first = hexToRgb(firstColor);

  const second = hexToRgb(secondColor);

  return rgbToHex({
    red:
      first.red +
      (second.red - first.red) * ratio,

    green:
      first.green +
      (second.green - first.green) * ratio,

    blue:
      first.blue +
      (second.blue - first.blue) * ratio,
  });
}


// ======================================================
// 12. LIGHTEN AND DARKEN COLORS
// ======================================================

export function lightenDesignColor(
  color: string,
  amount: number,
): string {
  return blendDesignColors(
    color,
    "#FFFFFF",
    amount,
  );
}

export function darkenDesignColor(
  color: string,
  amount: number,
): string {
  return blendDesignColors(
    color,
    "#000000",
    amount,
  );
}


// ======================================================
// 13. FONT UTILITIES
// ======================================================

export function normalizeDesignFont(
  fontFamily: string,
): string {
  const result =
    designFontFamilySchema.safeParse(
      fontFamily,
    );

  if (!result.success) {
    throw new AppError(
      `Invalid font family: ${fontFamily}`,
      400,
    );
  }

  return result.data;
}

export function isSupportedDesignFont(
  fontFamily: string,
  availableFonts: readonly string[],
): boolean {
  const normalized = normalizeDesignFont(
    fontFamily,
  ).toLowerCase();

  return availableFonts.some(
    (font) =>
      font.trim().toLowerCase() ===
      normalized,
  );
}

export function resolveSupportedDesignFont(
  preferredFont: string,
  availableFonts: readonly string[],
  fallbackFont = DEFAULT_FONT,
): string {
  const preferred = normalizeDesignFont(
    preferredFont,
  );

  const fallback = normalizeDesignFont(
    fallbackFont,
  );

  const matchedFont = availableFonts.find(
    (font) =>
      font.trim().toLowerCase() ===
      preferred.toLowerCase(),
  );

  if (matchedFont) {
    return normalizeDesignFont(matchedFont);
  }

  const matchedFallback =
    availableFonts.find(
      (font) =>
        font.trim().toLowerCase() ===
        fallback.toLowerCase(),
    );

  if (matchedFallback) {
    return normalizeDesignFont(
      matchedFallback,
    );
  }

  throw new AppError(
    "Neither the preferred nor fallback font is available.",
    400,
  );
}


// ======================================================
// 14. PAGE-BASED DESIGN SCALE
// ======================================================

export function getPageDesignScale(
  dimensions: PageDimensions,
): number {
  ensureValidDimensions(dimensions);

  const shortSide = Math.min(
    dimensions.widthMm,
    dimensions.heightMm,
  );

  return roundDesignValue(
    clampDesignValue(
      shortSide / 210,
      0.65,
      1.5,
    ),
    3,
  );
}


// ======================================================
// 15. TYPOGRAPHY SCALING
// Font sizes are measured in points.
// ======================================================

export function scaleDesignFontSize(
  baseSize: number,
  scale: number,
  minimumSize = 6,
  maximumSize = 144,
): number {
  if (
    !Number.isFinite(baseSize) ||
    baseSize <= 0 ||
    !Number.isFinite(scale) ||
    scale <= 0 ||
    minimumSize < 6 ||
    maximumSize > 144
  ) {
    throw new AppError(
      "Invalid typography scaling parameters.",
      400,
    );
  }

  return roundDesignValue(
    clampDesignValue(
      baseSize * scale,
      minimumSize,
      maximumSize,
    ),
  );
}


// ======================================================
// 16. FALLBACK MARGIN CALCULATION
// ======================================================

export function calculateDesignMargins(
  dimensions: PageDimensions,
): DesignMargins {
  ensureValidDimensions(dimensions);

  const shortSide = Math.min(
    dimensions.widthMm,
    dimensions.heightMm,
  );

  const margin = roundDesignValue(
    Math.min(
      clampDesignValue(
        shortSide * 0.057,
        5,
        18,
      ),
      shortSide * 0.2,
    ),
  );

  return {
    top: margin,
    right: margin,
    bottom: margin,
    left: margin,
  };
}


// ======================================================
// 17. FALLBACK SPACING CALCULATION
// ======================================================

export function calculateDesignSpacing(
  dimensions: PageDimensions,
): DesignSpacing {
  const scale = getPageDesignScale(
    dimensions,
  );

  return {
    sectionGap: roundDesignValue(
      clampDesignValue(5 * scale, 3, 8),
    ),

    blockGap: roundDesignValue(
      clampDesignValue(4 * scale, 2, 7),
    ),

    contentPadding: roundDesignValue(
      clampDesignValue(3 * scale, 2, 5),
    ),

    imageGap: roundDesignValue(
      clampDesignValue(4 * scale, 2, 7),
    ),
  };
}


// ======================================================
// 18. TEXT STYLE HELPER
// ======================================================

function createTextStyle(
  fontFamily: string,
  fontSize: number,
  fontWeight: DesignTextStyle["fontWeight"],
  color: string,
  lineHeight: number,
  textAlign: DesignTextStyle["textAlign"] =
    "left",
): DesignTextStyle {
  return {
    fontFamily,

    fontSize,

    fontWeight,

    fontStyle: "normal",

    lineHeight,

    letterSpacing: 0,

    color: normalizeDesignColor(color),

    textAlign,

    verticalAlign: "top",

    textDecoration: "none",
  };
}


// ======================================================
// 19. FALLBACK COLOR PALETTE
// ======================================================

function createFallbackPalette(
  overrides: Partial<DesignColorPalette> = {},
): DesignColorPalette {
  const palette = {
    ...DEFAULT_PALETTE,
    ...overrides,
  };

  return {
    primary: normalizeDesignColor(
      palette.primary,
    ),

    secondary: normalizeDesignColor(
      palette.secondary,
    ),

    accent: normalizeDesignColor(
      palette.accent,
    ),

    background: normalizeDesignColor(
      palette.background,
    ),

    surface: normalizeDesignColor(
      palette.surface,
    ),

    text: normalizeDesignColor(
      palette.text,
    ),

    mutedText: normalizeDesignColor(
      palette.mutedText,
    ),

    border: normalizeDesignColor(
      palette.border,
    ),

    additionalColors:
      palette.additionalColors.map(
        normalizeDesignColor,
      ),
  };
}


// ======================================================
// 20. FALLBACK DESIGN SYSTEM
//
// This is NOT a fixed flyer template.
// It provides initial styling for local development
// or missing creative design values.
// ======================================================

export function generateFallbackDesignSystem(
  dimensions: PageDimensions,
  options: FallbackDesignOptions = {},
): DesignSystem {
  ensureValidDimensions(dimensions);

  const scale = getPageDesignScale(
    dimensions,
  );

  const palette = createFallbackPalette(
    options.colorPalette,
  );

  const fontFamily = normalizeDesignFont(
    options.fontFamily ?? DEFAULT_FONT,
  );

  const background: DesignBackground =
    options.background ?? {
      type: "solid",
      color: palette.background,
    };

  // For complex backgrounds, the actual text contrast
  // must be checked during design validation.
  const referenceBackground =
    background.type === "solid"
      ? background.color
      : background.type === "image"
        ? background.fallbackColor
        : palette.background;

  const headingColor =
    resolveReadableTextColor(
      palette.primary,
      referenceBackground,
    );

  const bodyColor =
    resolveReadableTextColor(
      palette.text,
      referenceBackground,
    );

  const mutedColor =
    resolveReadableTextColor(
      palette.mutedText,
      referenceBackground,
    );

  const margins =
    options.margins ??
    calculateDesignMargins(dimensions);

  if (
    margins.left + margins.right >=
      dimensions.widthMm ||
    margins.top + margins.bottom >=
      dimensions.heightMm
  ) {
    throw new AppError(
      "Design margins exceed available page space.",
      400,
    );
  }

  const spacing =
    options.spacing ??
    calculateDesignSpacing(dimensions);

  const designSystem: DesignSystem = {
    colorPalette: palette,

    typography: {
      productName: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          20,
          scale,
          14,
          32,
        ),
        700,
        headingColor,
        1.15,
      ),

      headline: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          28,
          scale,
          18,
          42,
        ),
        700,
        headingColor,
        1.15,
      ),

      subheadline: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          14,
          scale,
          10,
          21,
        ),
        500,
        bodyColor,
        1.3,
      ),

      sectionHeading: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          14,
          scale,
          11,
          20,
        ),
        700,
        headingColor,
        1.25,
      ),

      body: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          11,
          scale,
          9,
          15,
        ),
        400,
        bodyColor,
        1.45,
      ),

      disclaimer: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          9,
          scale,
          8,
          12,
        ),
        400,
        bodyColor,
        1.35,
      ),

      pageNumber: createTextStyle(
        fontFamily,
        scaleDesignFontSize(
          9,
          scale,
          8,
          12,
        ),
        400,
        mutedColor,
        1.2,
        "center",
      ),
    },

    margins,

    spacing,

    background,

    imageStyle:
      options.imageStyle ?? {
        objectFit: "contain",
        positionX: 50,
        positionY: 50,
        border: null,
        shadow: null,
      },
  };

  return validateDesignSystem(
    designSystem,
  );
}