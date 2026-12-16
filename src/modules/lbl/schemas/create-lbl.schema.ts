
import { z } from "zod";

export const PAGE_FORMATS = {
  large_format: {
    label: "Large Format",
    width: 11,
    height: 17,
    unit: "in",
  },
  presentation_folder: {
    label: "Presentation Folder",
    width: 9,
    height: 12,
    unit: "in",
  },
  a4: {
    label: "A4",
    width: 8.3,
    height: 11.7,
    unit: "in",
  },
  us_letter: {
    label: "Standard US Letter",
    width: 8.5,
    height: 11,
    unit: "in",
  },
  a5: {
    label: "A5",
    width: 5.8,
    height: 8.3,
    unit: "in",
  },
  half_page: {
    label: "Half Page",
    width: 8.5,
    height: 5.5,
    unit: "in",
  },
  quarter_page: {
    label: "Quarter Page",
    width: 4.25,
    height: 5.5,
    unit: "in",
  },
  postcard: {
    label: "Postcard",
    width: 4,
    height: 6,
    unit: "in",
  },
  dl: {
    label: "DL",
    width: 3.9,
    height: 8.3,
    unit: "in",
  },
  rackcard: {
    label: "Rackcard",
    width: 3.5,
    height: 8.5,
    unit: "in",
  },
} as const;

export const pageFormatSchema = z.enum([
  "large_format",
  "presentation_folder",
  "a4",
  "us_letter",
  "a5",
  "half_page",
  "quarter_page",
  "postcard",
  "dl",
  "rackcard",
]);

export const pageSettingsSchema = z.object({
  pageCount: z
    .number()
    .int("Page count must be a whole number.")
    .min(2, "A flyer must contain at least 2 pages.")
    .max(20, "A maximum of 20 pages is allowed.")
    .refine(
      (value) => value % 2 === 0,
      "Page count must be an even number: 2, 4, 6, 8, etc."
    ),

  pageFormat: pageFormatSchema,

  orientation: z.enum(["portrait", "landscape"]),
});

export type PageFormat = z.infer<typeof pageFormatSchema>;
export type PageSettings = z.infer<typeof pageSettingsSchema>;

export const DEFAULT_PAGE_SETTINGS: PageSettings = {
  pageCount: 2,
  pageFormat: "a4",
  orientation: "portrait",
};

export const createLblSchema = z.object({
  productName: z
    .string()
    .trim()
    .min(2, "Product name must contain at least 2 characters."),

  companyName: z
    .string()
    .trim()
    .min(2, "Company name must contain at least 2 characters."),

  therapeuticArea: z
    .string()
    .trim()
    .min(1, "Please select a therapeutic area."),

  targetAudience: z
    .array(z.string().trim().min(1))
    .min(1, "Select at least one target audience."),

  productDescription: z
    .string()
    .trim()
    .min(20, "Description must contain at least 20 characters.")
    .max(5000, "Description cannot exceed 5000 characters."),

  pageSettings: pageSettingsSchema.optional(),
});

export const updateLblSchema = createLblSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one field to update."
  );

export type CreateLblInput = z.infer<typeof createLblSchema>;
export type UpdateLblInput = z.infer<typeof updateLblSchema>;

/**
 * Returns physical page dimensions in inches.
 * Landscape orientation swaps width and height.
 */
export const getPageDimensions = (
  pageFormat: PageFormat,
  orientation: "portrait" | "landscape"
) => {
  const format = PAGE_FORMATS[pageFormat];

  const width =
    orientation === "landscape" ? format.height : format.width;

  const height =
    orientation === "landscape" ? format.width : format.height;

  return {
    width,
    height,
    unit: "in" as const,
  };
};
