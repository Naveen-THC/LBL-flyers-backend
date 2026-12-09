
import {
  FLYER_CONTENT_SYSTEM_PROMPT,
} from "../../prompts";

import {
  validateFlyerContent,
  type FlyerContent,
  type DocumentAnalysis,
} from "../../schemas";

// Input required to generate flyer content.
export interface FlyerContentGenerationInput {
  projectInformation: Record<string, unknown>;
  analysis: DocumentAnalysis;
}

// Message structure for an AI provider.
type GenerationMessage = {
  role: "system" | "user";
  content: string;
};

// Provider-independent generation function.
// A mock function can be supplied during testing.
export type GenerateFlyerContentResponse = (
  messages: GenerationMessage[],
) => Promise<string | null>;

// Generate and validate flyer content.
export async function generateFlyerContent(
  input: FlyerContentGenerationInput,
  generateResponse: GenerateFlyerContentResponse,
): Promise<FlyerContent> {

  // Step 1: Validate input.
  if (
    !input.projectInformation ||
    typeof input.projectInformation !== "object" ||
    Array.isArray(input.projectInformation)
  ) {
    throw new Error("Valid project information is required.");
  }

  if (!input.analysis) {
    throw new Error("Document analysis is required.");
  }

  // Step 2: Ensure human review is required.
  if (input.analysis.reviewRequired !== true) {
    throw new Error(
      "Document analysis must require human review.",
    );
  }

  // Step 3: Prepare information for content generation.
  const userInput = {
    projectInformation: input.projectInformation,
    documentAnalysis: input.analysis,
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

  // Step 4: Request generated content.
  const responseContent = await generateResponse(messages);

  if (!responseContent?.trim()) {
    throw new Error(
      "Content generation returned an empty response.",
    );
  }

  // Step 5: Parse JSON response.
  let parsedResponse: unknown;

  try {
    parsedResponse = JSON.parse(responseContent);
  } catch {
    throw new Error(
      "Content generation returned invalid JSON.",
    );
  }

  // Step 6: Validate generated flyer content.
  return validateFlyerContent(parsedResponse);
}
