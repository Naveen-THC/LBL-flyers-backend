import { requestTrackedOpenAIText } from "../../../integrations/openai-request.service";

import { analyzeDocuments } from "../services/analysis/document-analysis.service";

import type { AIContentProvider } from "../services/ai-content-generation.service";

// ======================================================
// 1. ACTUAL OPENAI CONTENT PROVIDER
// ======================================================

export const openaiContentProvider: AIContentProvider = {
  async analyzeDocuments(input, context) {
    return analyzeDocuments(
      input,

      async (messages) => {
        const response = await requestTrackedOpenAIText({
          messages,

          purpose: "content",

          temperature: 0,

          context: {
            ...context,

            operation: "document_analysis",
          },
        });

        console.log("OpenAI Analysis Response:", {
          model: response.model,
          finishReason: response.choices[0]?.finish_reason,
          hasContent: Boolean(response.choices[0]?.message?.content),
          contentLength: response.choices[0]?.message?.content?.length ?? 0,
        });
        return response.choices[0]?.message?.content ?? null;
      },
    );
  },

  async generateResponse(messages, context) {
    const response = await requestTrackedOpenAIText({
      messages,

      purpose: "content",

      context: context ?? {
        operation: "flyer_content_generation",
      },
    });

    return response.choices[0]?.message?.content ?? null;
  },
};
