
import { z } from "zod";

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
});

export const updateLblSchema = createLblSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one field to update."
  );

  

export type CreateLblInput = z.infer<typeof createLblSchema>;
export type UpdateLblInput = z.infer<typeof updateLblSchema>;

