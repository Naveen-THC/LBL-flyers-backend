import { z } from "zod";

// ======================================================
// 1. COLOR SYSTEM
// ======================================================

export const designColorSchema = z
  .string()
  .regex(
    /^#[0-9A-Fa-f]{6}$/,
    "Color must be a valid six-digit HEX color.",
  );

export const designColorPaletteSchema = z.object({
  primary: designColorSchema,
  secondary: designColorSchema,
  accent: designColorSchema,
  background: designColorSchema,
  surface: designColorSchema,
  text: designColorSchema,
  mutedText: designColorSchema,
  border: designColorSchema,

  additionalColors: z
    .array(designColorSchema)
    .max(20)
    .default([]),
});


// ======================================================
// 2. FONT SYSTEM
// ======================================================

// Font names are flexible.
// Actual availability will be checked by the renderer.
export const designFontFamilySchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9 -]*$/,
    "Invalid font family name.",
  );

export const designTextStyleSchema = z.object({
  fontFamily: designFontFamilySchema,

  fontSize: z.number().min(6).max(144),

  fontWeight: z.union([
    z.literal(100),
    z.literal(200),
    z.literal(300),
    z.literal(400),
    z.literal(500),
    z.literal(600),
    z.literal(700),
    z.literal(800),
    z.literal(900),
  ]),

  fontStyle: z.enum([
    "normal",
    "italic",
  ]).default("normal"),

  lineHeight: z.number().min(1).max(3),

  letterSpacing: z
    .number()
    .min(-1)
    .max(5)
    .default(0),

  color: designColorSchema,

  textAlign: z.enum([
    "left",
    "center",
    "right",
    "justify",
  ]),

  verticalAlign: z.enum([
    "top",
    "middle",
    "bottom",
  ]).default("top"),

  textDecoration: z.enum([
    "none",
    "underline",
  ]).default("none"),
});


// ======================================================
// 3. SHARED TYPOGRAPHY
// ======================================================

export const designTypographySchema = z.object({
  productName: designTextStyleSchema,
  headline: designTextStyleSchema,
  subheadline: designTextStyleSchema,
  sectionHeading: designTextStyleSchema,
  body: designTextStyleSchema,
  disclaimer: designTextStyleSchema,
  pageNumber: designTextStyleSchema,
});


// ======================================================
// 4. MARGINS AND PADDING
// All physical measurements are in millimeters.
// ======================================================

export const designMarginsSchema = z.object({
  top: z.number().min(0).max(50),
  right: z.number().min(0).max(50),
  bottom: z.number().min(0).max(50),
  left: z.number().min(0).max(50),
});

export const designPaddingSchema = z.object({
  top: z.number().min(0).max(30),
  right: z.number().min(0).max(30),
  bottom: z.number().min(0).max(30),
  left: z.number().min(0).max(30),
});

export const designSpacingSchema = z.object({
  sectionGap: z.number().min(0).max(30),
  blockGap: z.number().min(0).max(30),
  contentPadding: z.number().min(0).max(30),
  imageGap: z.number().min(0).max(30),
});


// ======================================================
// 5. GRADIENT SYSTEM
// ======================================================

export const designGradientStopSchema = z.object({
  color: designColorSchema,

  position: z.number().min(0).max(100),

  opacity: z.number().min(0).max(1).default(1),
});

export const designGradientSchema = z.object({
  type: z.enum([
    "linear",
    "radial",
  ]),

  angle: z.number().min(0).max(360).default(0),

  centerX: z.number().min(0).max(100).default(50),

  centerY: z.number().min(0).max(100).default(50),

  stops: z
    .array(designGradientStopSchema)
    .min(2)
    .max(10),
}).superRefine((data, ctx) => {
  data.stops.forEach((stop, index) => {
    if (
      index > 0 &&
      stop.position < data.stops[index - 1]!.position
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stops", index, "position"],
        message:
          "Gradient stops must be arranged in ascending order.",
      });
    }
  });
});


// ======================================================
// 6. BACKGROUND SYSTEM
// ======================================================

const solidBackgroundSchema = z.object({
  type: z.literal("solid"),

  color: designColorSchema,
});

const gradientBackgroundSchema = z.object({
  type: z.literal("gradient"),

  gradient: designGradientSchema,
});

const imageBackgroundSchema = z.object({
  type: z.literal("image"),

  // Reference an existing uploaded image.
  assetId: z.string().trim().min(1),

  fallbackColor: designColorSchema,

  objectFit: z.enum([
    "contain",
    "cover",
  ]),

  positionX: z.number().min(0).max(100).default(50),

  positionY: z.number().min(0).max(100).default(50),

  opacity: z.number().min(0).max(1).default(1),

  overlayColor: designColorSchema.nullable().default(null),

  overlayOpacity: z.number().min(0).max(1).default(0),
});

export const designBackgroundSchema = z.discriminatedUnion(
  "type",
  [
    solidBackgroundSchema,
    gradientBackgroundSchema,
    imageBackgroundSchema,
  ],
);


// ======================================================
// 7. BORDER SYSTEM
// ======================================================

export const designBorderRadiusSchema = z.object({
  topLeft: z.number().min(0).max(100),
  topRight: z.number().min(0).max(100),
  bottomRight: z.number().min(0).max(100),
  bottomLeft: z.number().min(0).max(100),
});

export const designBorderSchema = z.object({
  width: z.number().min(0).max(5),

  color: designColorSchema,

  style: z.enum([
    "solid",
    "dashed",
    "dotted",
  ]),

  radius: designBorderRadiusSchema,
});


// ======================================================
// 8. SHADOW SYSTEM
// ======================================================

export const designShadowSchema = z.object({
  offsetX: z.number().min(-20).max(20),

  offsetY: z.number().min(-20).max(20),

  blur: z.number().min(0).max(30),

  spread: z.number().min(-10).max(10),

  color: designColorSchema,

  opacity: z.number().min(0).max(1),
});


// ======================================================
// 9. IMAGE STYLING
// ======================================================

export const designImageStyleSchema = z.object({
  objectFit: z.enum([
    "contain",
    "cover",
  ]),

  positionX: z.number().min(0).max(100).default(50),

  positionY: z.number().min(0).max(100).default(50),

  border: designBorderSchema.nullable().default(null),

  shadow: designShadowSchema.nullable().default(null),
});


// ======================================================
// 10. INDIVIDUAL ELEMENT STYLING
// ======================================================

export const designElementStyleSchema = z.object({
  background: designBackgroundSchema
    .nullable()
    .default(null),

  padding: designPaddingSchema
    .nullable()
    .default(null),

  border: designBorderSchema
    .nullable()
    .default(null),

  shadow: designShadowSchema
    .nullable()
    .default(null),
});


// ======================================================
// 11. COMPLETE SHARED DESIGN SYSTEM
// ======================================================

export const designSystemSchema = z.object({
  colorPalette: designColorPaletteSchema,

  typography: designTypographySchema,

  margins: designMarginsSchema,

  spacing: designSpacingSchema,

  background: designBackgroundSchema,

  imageStyle: designImageStyleSchema,
});


// ======================================================
// 12. TYPESCRIPT TYPES
// ======================================================

export type DesignColorPalette = z.infer<
  typeof designColorPaletteSchema
>;

export type DesignFontFamily = z.infer<
  typeof designFontFamilySchema
>;

export type DesignTextStyle = z.infer<
  typeof designTextStyleSchema
>;

export type DesignTypography = z.infer<
  typeof designTypographySchema
>;

export type DesignMargins = z.infer<
  typeof designMarginsSchema
>;

export type DesignPadding = z.infer<
  typeof designPaddingSchema
>;

export type DesignSpacing = z.infer<
  typeof designSpacingSchema
>;

export type DesignGradient = z.infer<
  typeof designGradientSchema
>;

export type DesignBackground = z.infer<
  typeof designBackgroundSchema
>;

export type DesignBorder = z.infer<
  typeof designBorderSchema
>;

export type DesignShadow = z.infer<
  typeof designShadowSchema
>;

export type DesignImageStyle = z.infer<
  typeof designImageStyleSchema
>;

export type DesignElementStyle = z.infer<
  typeof designElementStyleSchema
>;

export type DesignSystem = z.infer<
  typeof designSystemSchema
>;


// ======================================================
// 13. VALIDATION
// ======================================================

export function validateDesignSystem(
  data: unknown,
): DesignSystem {
  return designSystemSchema.parse(data);
}