import app from "./app";

import { env } from "./config";

import {
  isOpenAIEnabled,
} from "./integrations/openai.client";

import {
  configureAIContentProvider,
} from "./modules/ai-content/services/ai-content-generation.service";

import {
  openaiContentProvider,
} from "./modules/ai-content/providers/openai-content.provider";

import {
  configureFlyerDesignGeneration,
} from "./modules/templates/services/flyer-design-generation.service";

import {
  localCreativeDesignProvider,
  openaiCreativeDesignProvider,
} from "./modules/templates/providers";

// ======================================================
// 1. SUPPORTED DESIGN FONTS
// ======================================================

const AVAILABLE_DESIGN_FONTS: readonly string[] = [
  "Arial",
];

// ======================================================
// 2. CONFIGURE AI CONTENT PROVIDER
// ======================================================

const configureContentProvider = (): void => {
  if (
    isOpenAIEnabled() &&
    env.OPENAI_MODEL
  ) {
    configureAIContentProvider(
      openaiContentProvider,
    );

    console.log(
      "AI Content Provider: OpenAI configured",
    );

    return;
  }

  console.log(
    "AI Content Provider: Disabled or not configured",
  );
};

// ======================================================
// 3. CONFIGURE CREATIVE DESIGN PROVIDER
// ======================================================

const configureDesignProvider = (): void => {
  // Actual AI design generation.
  if (env.AI_ENABLED) {
    if (
      isOpenAIEnabled() &&
      env.OPENAI_DESIGN_MODEL
    ) {
      configureFlyerDesignGeneration({
        provider: openaiCreativeDesignProvider,

        availableFonts: AVAILABLE_DESIGN_FONTS,
      });

      console.log(
        "Creative Design Provider: OpenAI configured",
      );

      return;
    }

    // Never silently switch to the local provider
    // when actual AI is enabled but misconfigured.

    console.log(
      "Creative Design Provider: OpenAI not configured",
    );

    return;
  }

  // Local design generation is allowed only
  // during development and testing.

  if (
    env.NODE_ENV === "development" ||
    env.NODE_ENV === "test"
  ) {
    configureFlyerDesignGeneration({
      provider: localCreativeDesignProvider,

      availableFonts: AVAILABLE_DESIGN_FONTS,
    });

    console.log(
      "Creative Design Provider: Local configured",
    );

    return;
  }

  console.log(
    "Creative Design Provider: Disabled",
  );
};

// ======================================================
// 4. CONFIGURE ALL PROVIDERS
// ======================================================

const configureProviders = (): void => {
  configureContentProvider();

  configureDesignProvider();
};

// ======================================================
// 5. START SERVER
// ======================================================

const startServer = (): void => {
  configureProviders();

  const server = app.listen(
    env.PORT,

    () => {
      console.log(
        "------------------------------------",
      );

      console.log(
        "LBL Pharmacy Backend",
      );

      console.log(
        `Environment: ${env.NODE_ENV}`,
      );

      console.log(
        `Server running on port ${env.PORT}`,
      );

      console.log(
        `Health: http://localhost:${env.PORT}/api/health`,
      );

      console.log(
        "------------------------------------",
      );
    },
  );

  server.on("error", (error) => {
    console.error(
      "Server startup error:",
      error,
    );

    process.exit(1);
  });
};

startServer();