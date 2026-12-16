import { z } from "zod";

import {
  flyerContentSchema,
} from "../../ai-content/schemas/flyer-content.schema";

import {
  designSystemSchema,
  designBackgroundSchema,
  designImageStyleSchema,
  designTextStyleSchema,
  designElementStyleSchema,
} from "./design-system.schema";


// ======================================================
// 1. COMMON SCHEMAS
// ======================================================

const requiredTextSchema = z.string().trim().min(1);

const identifierSchema = requiredTextSchema.max(200);

const timestampSchema = z.iso.datetime({
  offset: true,
});

// Reuse existing flyer page settings.
export const designPageSettingsSchema =
  flyerContentSchema.shape.pageSettings;


// ======================================================
// 2. CREATIVE DIRECTION
// ======================================================

// These are descriptive properties, not fixed categories.
export const designConceptSchema = z.object({
  name: requiredTextSchema.max(150),

  description: requiredTextSchema.max(2000),

  visualStyle: requiredTextSchema.max(300),

  designRationale: requiredTextSchema.max(2000),

  keywords: z
    .array(requiredTextSchema.max(80))
    .max(20),
});


// ======================================================
// 3. ELEMENT POSITION
// Measurements are in millimeters.
// ======================================================

export const designBlockPositionSchema = z.object({
  x: z.number().min(0),

  y: z.number().min(0),

  width: z.number().positive().max(1000),

  height: z.number().positive().max(1000),
});


// ======================================================
// 4. COMMON ELEMENT PROPERTIES
// ======================================================

const baseBlockSchema = z.object({
  id: identifierSchema,

  position: designBlockPositionSchema,

  zIndex: z.number().int().min(0).max(1000),

  opacity: z.number().min(0).max(1).default(1),

  rotation: z.number().min(-360).max(360).default(0),

  style: designElementStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 5. PRODUCT NAME ELEMENT
// ======================================================

const productNameBlockSchema = baseBlockSchema.extend({
  type: z.literal("product_name"),

  textStyle: designTextStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 6. HEADLINE ELEMENT
// ======================================================

const headlineBlockSchema = baseBlockSchema.extend({
  type: z.literal("headline"),

  textStyle: designTextStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 7. SUBHEADLINE ELEMENT
// ======================================================

const subheadlineBlockSchema = baseBlockSchema.extend({
  type: z.literal("subheadline"),

  textStyle: designTextStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 8. CONTENT SECTION ELEMENT
// References existing saved medical content.
// ======================================================

const sectionBlockSchema = baseBlockSchema.extend({
  type: z.literal("section"),

  sectionIndex: z.number().int().min(0),

  displayHeading: z.literal(true),

  headingStyle: designTextStyleSchema
    .nullable()
    .default(null),

  bodyStyle: designTextStyleSchema
    .nullable()
    .default(null),

  headingGap: z.number().min(0).max(20).default(2),
});


// ======================================================
// 9. IMAGE ELEMENT
// References existing uploaded flyer assets.
// ======================================================

const imageBlockSchema = baseBlockSchema.extend({
  type: z.literal("image"),

  assetId: identifierSchema,

  imageStyle: designImageStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 10. DISCLAIMER ELEMENT
// ======================================================

const disclaimerBlockSchema = baseBlockSchema.extend({
  type: z.literal("disclaimer"),

  textStyle: designTextStyleSchema
    .nullable()
    .default(null),
});


// ======================================================
// 11. PAGE NUMBER ELEMENT
// ======================================================

const pageNumberBlockSchema = baseBlockSchema.extend({
  type: z.literal("page_number"),

  textStyle: designTextStyleSchema
    .nullable()
    .default(null),

  format: z.enum([
    "number",
    "page_number",
    "number_of_total",
  ]).default("number"),
});


// ======================================================
// 12. DECORATIVE ELEMENT
// These are rendering primitives, not fixed layouts.
// ======================================================

const decorationBlockSchema = baseBlockSchema.extend({
  type: z.literal("decoration"),

  shape: z.enum([
    "rectangle",
    "rounded_rectangle",
    "circle",
    "ellipse",
    "triangle",
    "diamond",
    "line",
    "polygon",
  ]),

  fill: designBackgroundSchema,

  // Used only for custom polygons.
  // Coordinates are normalized between 0 and 100.
  points: z.array(
    z.object({
      x: z.number().min(0).max(100),
      y: z.number().min(0).max(100),
    }),
  ).min(3).max(30).nullable().default(null),
});


// ======================================================
// 13. ALL SUPPORTED DESIGN ELEMENTS
// ======================================================

export const designBlockSchema = z.discriminatedUnion(
  "type",
  [
    productNameBlockSchema,
    headlineBlockSchema,
    subheadlineBlockSchema,
    sectionBlockSchema,
    imageBlockSchema,
    disclaimerBlockSchema,
    pageNumberBlockSchema,
    decorationBlockSchema,
  ],
).superRefine((block, ctx) => {
  if (block.type === "decoration") {
    if (
      block.shape === "polygon" &&
      block.points === null
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["points"],
        message:
          "Polygon decorations require at least three points.",
      });
    }

    if (
      block.shape !== "polygon" &&
      block.points !== null
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["points"],
        message:
          "Custom points are only supported for polygons.",
      });
    }
  }

  // Medical text and uploaded images must remain visible.
  if (
    block.type !== "decoration" &&
    block.opacity !== 1
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["opacity"],
      message:
        "Content and image elements must remain fully opaque.",
    });
  }
});


// ======================================================
// 14. DESIGN WARNINGS
// ======================================================

export const designWarningSchema = z.object({
  code: z.enum([
    "content_overflow_risk",
    "image_space_insufficient",
    "unassigned_image",
    "empty_page",
    "layout_constraint",
    "source_content_omitted",
    "element_overlap",
    "low_text_contrast",
    "unsupported_font",
    "invalid_asset_reference",
    "design_similarity",
  ]),

  severity: z.enum([
    "info",
    "warning",
    "error",
  ]),

  pageNumber: z
    .number()
    .int()
    .min(1)
    .max(20)
    .nullable(),

  blockId: identifierSchema.nullable().default(null),

  message: requiredTextSchema.max(2000),
});


// ======================================================
// 15. ROTATED ELEMENT BOUNDARIES
// Rotation is measured around the element center.
// ======================================================

function getRotatedBounds(
  position: z.infer<typeof designBlockPositionSchema>,
  rotation: number,
) {
  const radians = (rotation * Math.PI) / 180;

  const cos = Math.abs(Math.cos(radians));

  const sin = Math.abs(Math.sin(radians));

  const rotatedWidth =
    position.width * cos +
    position.height * sin;

  const rotatedHeight =
    position.width * sin +
    position.height * cos;

  const centerX =
    position.x + position.width / 2;

  const centerY =
    position.y + position.height / 2;

  return {
    left: centerX - rotatedWidth / 2,

    top: centerY - rotatedHeight / 2,

    right: centerX + rotatedWidth / 2,

    bottom: centerY + rotatedHeight / 2,
  };
}


// ======================================================
// 16. INDIVIDUAL PAGE DESIGN
// No predefined layout category.
// ======================================================

export const flyerPageDesignSchema = z.object({
  pageNumber: z.number().int().min(1).max(20),

  designIntent: requiredTextSchema.max(1000),

  widthMm: z.number().positive().max(1000),

  heightMm: z.number().positive().max(1000),

  background: designBackgroundSchema,

  blocks: z.array(designBlockSchema).min(1).max(200),

  overflowRisk: z.enum([
    "low",
    "medium",
    "high",
  ]),
}).superRefine((page, ctx) => {
  const blockIds = new Set<string>();

  const tolerance = 0.001;

  page.blocks.forEach((block, index) => {
    // Prevent duplicate element IDs.
    if (blockIds.has(block.id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["blocks", index, "id"],
        message: "Duplicate design element ID.",
      });
    }

    blockIds.add(block.id);

    // Validate original element boundaries.
    const { x, y, width, height } = block.position;

    if (
      x + width > page.widthMm + tolerance ||
      y + height > page.heightMm + tolerance
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["blocks", index, "position"],
        message:
          "Design element exceeds page boundaries.",
      });
    }

    // Validate rotated element boundaries.
    const bounds = getRotatedBounds(
      block.position,
      block.rotation,
    );

    if (
      bounds.left < -tolerance ||
      bounds.top < -tolerance ||
      bounds.right > page.widthMm + tolerance ||
      bounds.bottom > page.heightMm + tolerance
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["blocks", index, "rotation"],
        message:
          "Rotated design element exceeds page boundaries.",
      });
    }
  });
});


// ======================================================
// 17. COMPLETE FLYER DESIGN PLAN
// ======================================================

export const flyerDesignPlanSchema = z.object({
  // Version 2 represents the flexible design architecture.
  schemaVersion: z.literal(2),

  projectId: identifierSchema,

  draftId: identifierSchema,

  sourceDraftUpdatedAt: timestampSchema,

  sourceFingerprint: z
    .string()
    .regex(/^[a-f0-9]{64}$/),

  planningMethod: z.enum([
    "rule_based",
    "ai_assisted",
  ]),

  // Identifies an individual generation request.
  generationId: identifierSchema,

  variationSeed: z.string().trim().min(1).max(200),

  concept: designConceptSchema,

  pageSettings: designPageSettingsSchema,

  designSystem: designSystemSchema,

  pages: z.array(flyerPageDesignSchema).min(2).max(20),

  warnings: z.array(designWarningSchema).max(1000),

  reviewRequired: z.literal(true),

  status: z.literal("draft"),

  generatedAt: timestampSchema,
}).superRefine((data, ctx) => {
  const pageCount = data.pageSettings.pageCount;

  const tolerance = 0.001;

  // Maintain the existing even-page-count requirement.
  if (pageCount % 2 !== 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["pageSettings", "pageCount"],
      message: "Flyer page count must be even.",
    });
  }

  if (data.pages.length !== pageCount) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["pages"],
      message:
        "Design page count must match the selected page count.",
    });
  }

  const pageNumbers = new Set<number>();

  const globalBlockIds = new Set<string>();

  const firstPage = data.pages[0];

  data.pages.forEach((page, pageIndex) => {
    // Validate page numbering.
    if (pageNumbers.has(page.pageNumber)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pages", pageIndex, "pageNumber"],
        message: "Duplicate page number.",
      });
    }

    pageNumbers.add(page.pageNumber);

    if (page.pageNumber !== pageIndex + 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pages", pageIndex, "pageNumber"],
        message:
          "Pages must be arranged in sequential order.",
      });
    }

    // Validate selected orientation.
    const orientation = data.pageSettings.orientation;

    if (
      (
        orientation === "portrait" &&
        page.widthMm > page.heightMm
      ) ||
      (
        orientation === "landscape" &&
        page.widthMm < page.heightMm
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pages", pageIndex],
        message:
          "Page dimensions do not match the selected orientation.",
      });
    }

    // All pages must use the same physical dimensions.
    if (
      firstPage &&
      (
        Math.abs(page.widthMm - firstPage.widthMm) >
          tolerance ||
        Math.abs(page.heightMm - firstPage.heightMm) >
          tolerance
      )
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pages", pageIndex],
        message:
          "All flyer pages must use consistent dimensions.",
      });
    }

    // Ensure the shared margins leave usable page space.
    const margins = data.designSystem.margins;

    if (
      margins.left + margins.right >= page.widthMm ||
      margins.top + margins.bottom >= page.heightMm
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pages", pageIndex],
        message:
          "Design margins exceed the available page space.",
      });
    }

    // Ensure element IDs are unique across all pages.
    page.blocks.forEach((block, blockIndex) => {
      if (globalBlockIds.has(block.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [
            "pages",
            pageIndex,
            "blocks",
            blockIndex,
            "id",
          ],
          message:
            "Design element IDs must be globally unique.",
        });
      }

      globalBlockIds.add(block.id);
    });
  });

  // Validate warning references.
  data.warnings.forEach((warning, index) => {
    if (
      warning.pageNumber !== null &&
      warning.pageNumber > pageCount
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["warnings", index, "pageNumber"],
        message:
          "Warning references an invalid page.",
      });
    }

    if (
      warning.blockId !== null &&
      !globalBlockIds.has(warning.blockId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["warnings", index, "blockId"],
        message:
          "Warning references an unknown design element.",
      });
    }

    if (
      warning.pageNumber !== null &&
      warning.blockId !== null
    ) {
      const page = data.pages.find(
        (item) => item.pageNumber === warning.pageNumber,
      );

      if (
        !page?.blocks.some(
          (block) => block.id === warning.blockId,
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["warnings", index, "blockId"],
          message:
            "Warning element does not belong to the referenced page.",
        });
      }
    }
  });
});


// ======================================================
// 18. TYPESCRIPT TYPES
// ======================================================

export type DesignPageSettings = z.infer<
  typeof designPageSettingsSchema
>;

export type DesignConcept = z.infer<
  typeof designConceptSchema
>;

export type DesignBlockPosition = z.infer<
  typeof designBlockPositionSchema
>;

export type DesignBlock = z.infer<
  typeof designBlockSchema
>;

export type DesignWarning = z.infer<
  typeof designWarningSchema
>;

export type FlyerPageDesign = z.infer<
  typeof flyerPageDesignSchema
>;

export type FlyerDesignPlan = z.infer<
  typeof flyerDesignPlanSchema
>;


// ======================================================
// 19. VALIDATION
// ======================================================

export function validateFlyerDesignPlan(
  data: unknown,
): FlyerDesignPlan {
  return flyerDesignPlanSchema.parse(data);
}