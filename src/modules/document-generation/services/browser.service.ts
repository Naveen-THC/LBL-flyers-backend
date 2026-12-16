import {
  chromium,
  type Page,
} from "playwright";

import { AppError } from "../../../shared/errors";

import type {
  RenderValidationResult,
  RenderValidationIssue,
} from "../types/render-context.types";

export async function withRenderPage<T>(
  html: string,
  callback: (page: Page) => Promise<T>,
): Promise<T> {
  const browser = await chromium.launch({
    headless: true,
  });

  try {
    const context = await browser.newContext({
      viewport: {
        width: 1920,
        height: 1080,
      },
      deviceScaleFactor: 3,
      javaScriptEnabled: false,
      serviceWorkers: "block",
    });

    try {
      await context.route("**/*", (route) =>
        route.abort(),
      );

      const page = await context.newPage();

      page.setDefaultTimeout(30_000);

      await page.setContent(html, {
        waitUntil: "load",
        timeout: 30_000,
      });

      await page.evaluate(async () => {
        await document.fonts.ready;

        await Promise.all(
          Array.from(document.images).map(
            (image) => image.decode(),
          ),
        );
      });

      return await callback(page);
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

export async function validateRenderedPage(
  page: Page,
): Promise<RenderValidationResult> {
  const issues =
    await page.evaluate<RenderValidationIssue[]>(() => {
      const results: RenderValidationIssue[] = [];

      const pages =
        document.querySelectorAll<HTMLElement>(
          ".flyer-page",
        );

      for (const flyerPage of pages) {
        const pageNumber = Number(
          flyerPage.dataset.pageNumber,
        );

        const pageBounds =
          flyerPage.getBoundingClientRect();

        const blocks =
          flyerPage.querySelectorAll<HTMLElement>(
            ".flyer-block",
          );

        for (const block of blocks) {
          const blockId =
            block.dataset.blockId ?? "";

          const content =
            block.querySelector<HTMLElement>(
              ".block-content",
            );

          if (
            block.dataset.text === "true" &&
            content
          ) {
            const horizontalOverflow =
              content.scrollWidth >
              content.clientWidth + 2;

            const verticalOverflow =
              content.scrollHeight >
              content.clientHeight + 2;

            if (
              horizontalOverflow ||
              verticalOverflow
            ) {
              results.push({
                pageNumber,
                blockId,
                code: "TEXT_OVERFLOW",
                message:
                  "Rendered text exceeds its allocated block.",
              });
            }
          }

          const bounds =
            block.getBoundingClientRect();

          if (
            bounds.left < pageBounds.left - 2 ||
            bounds.top < pageBounds.top - 2 ||
            bounds.right > pageBounds.right + 2 ||
            bounds.bottom > pageBounds.bottom + 2
          ) {
            results.push({
              pageNumber,
              blockId,
              code: "PAGE_OVERFLOW",
              message:
                "Rendered block exceeds page boundaries.",
            });
          }
        }
      }

      return results;
    });

  return {
    valid: issues.length === 0,
    issues,
    reviewRequired: true,
  };
}

export function assertRenderedPageValid(
  result: RenderValidationResult,
): void {
  if (!result.valid) {
    throw new AppError(
      `Flyer rendering validation failed: ${
        result.issues
          .map(
            (issue) =>
              `Page ${issue.pageNumber}, ${issue.blockId}: ${issue.message}`,
          )
          .join("; ")
      }`,
      422,
    );
  }
}