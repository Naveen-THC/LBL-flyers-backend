
import { AppError } from "../../../../shared/errors";
import { ZodError } from "zod";

import {
  FLYER_CONTENT_SYSTEM_PROMPT,
} from "../../prompts";

import {
  validateFlyerContent,
  type FlyerContent,
} from "../../schemas";

export interface FlyerPageSettings {
  pageCount: number;
  pageFormat:
    | "large_format"
    | "presentation_folder"
    | "a4"
    | "us_letter"
    | "a5"
    | "half_page"
    | "quarter_page"
    | "postcard"
    | "dl"
    | "rackcard";
  orientation: "portrait" | "landscape";
}

export interface FlyerContentGenerationInput {
  projectInformation: Record<string, unknown>;
  analysis: import("../../schemas").DocumentAnalysis;
  pageSettings: FlyerPageSettings;
}

type GenerationMessage = {
  role: "system" | "user";
  content: string;
};

export type GenerateFlyerContentResponse = (
  messages: GenerationMessage[],
) => Promise<string | null>;

export async function generateFlyerContent(
  input: FlyerContentGenerationInput,
  generateResponse: GenerateFlyerContentResponse,
): Promise<FlyerContent> {
  if (
    !input.projectInformation ||
    typeof input.projectInformation !== "object" ||
    Array.isArray(input.projectInformation)
  ) {
    throw new AppError("Valid project information is required.", 400);
  }

  if (!input.analysis) {
    throw new AppError("Document analysis is required.", 400);
  }

  if (input.analysis.reviewRequired !== true) {
    throw new AppError(
      "Document analysis must require human review.",
      400,
    );
  }

  if (
    !input.pageSettings ||
    !Number.isInteger(input.pageSettings.pageCount) ||
    input.pageSettings.pageCount < 2 ||
    input.pageSettings.pageCount > 20 ||
    input.pageSettings.pageCount % 2 !== 0
  ) {
    throw new AppError("Valid even flyer page settings are required.", 400);
  }

  const userInput = {
    projectInformation: input.projectInformation,
    documentAnalysis: input.analysis,
    pageSettings: input.pageSettings,
  };

  const messages: GenerationMessage[] = [
    {
      role: "system",
      content: FLYER_CONTENT_SYSTEM_PROMPT,
    },
    {
      role: "user",
      content: JSON.stringify(userInput),
    },
  ];

  let responseContent: string | null;

  try {
    responseContent = await generateResponse(messages);
  } catch {
    throw new AppError("AI content generation provider request failed.", 502);
  }

  if (!responseContent?.trim()) {
    throw new AppError(
      "Content generation returned an empty response.",
      502,
    );
  }

  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(responseContent);
  } catch {
    throw new AppError(
      "Content generation returned invalid JSON.",
      502,
    );
  }

let flyerContent: FlyerContent;

try {
  flyerContent = validateFlyerContent(
    parsedResponse,
  );

  console.log(
    "Flyer Content: Zod validation successful.",
  );

} catch (error) {
  if (error instanceof ZodError) {
    console.error(
      "FLYER CONTENT SCHEMA VALIDATION FAILED:",
      error.issues.map((issue) => ({
        path: issue.path.map(String).join("."),
        code: issue.code,
        message: issue.message,
      })),
    );
  }

  throw new AppError(
    "AI returned flyer content that does not match the required page-aware structure.",
    502,
  );
}

  const generatedSettings = flyerContent.pageSettings;

  if (
    generatedSettings.pageCount !== input.pageSettings.pageCount ||
    generatedSettings.pageFormat !== input.pageSettings.pageFormat ||
    generatedSettings.orientation !== input.pageSettings.orientation
  ) {
    throw new AppError(
      "AI changed the page settings selected for this project.",
      502,
    );
  }

  return flyerContent;
}
