import { AppError } from "../../../shared/errors";

import {
  getSavedFlyerDesignDetails,
} from "../../templates/services/flyer-design-storage.service";

import {
  buildFlyerRenderContext,
} from "./render-context.service";

import {
  withRenderPage,
  validateRenderedPage,
  assertRenderedPageValid,
} from "./browser.service";

import {
  renderFlyerHtml,
} from "../renderers/html-renderer";

import {
  exportFlyerPdf,
} from "../exporters/pdf.exporter";

import {
  exportFlyerImage,
} from "../exporters/image.exporter";

import type {
  FlyerRenderInput,
  FlyerPreviewInput,
  FlyerExportInput,
  FlyerExportResult,
  FlyerHtmlPreviewResult,
} from "../types/flyer-export.types";

// Initial concurrency protection.
// Prevent multiple Chromium processes from
// consuming excessive server memory.

const MAX_CONCURRENT_RENDERS = 2;

let activeRenders = 0;

async function withRenderLimit<T>(
  callback: () => Promise<T>,
): Promise<T> {
  if (activeRenders >= MAX_CONCURRENT_RENDERS) {
    throw new AppError(
      "The rendering service is busy. Please try again shortly.",
      503,
    );
  }

  activeRenders += 1;

  try {
    return await callback();
  } finally {
    activeRenders -= 1;
  }
}

// ======================================================
// 1. SOURCE VALIDATION
// ======================================================

async function assertDesignStillCurrent(
  input: FlyerRenderInput,
): Promise<void> {
  const details = await getSavedFlyerDesignDetails(
    input.projectId,
    input.draftId,
    input.designId,
  );

  if (details.isStale) {
    throw new AppError(
      "Flyer content or assets changed during rendering. Generate a new design.",
      409,
    );
  }
}

// ======================================================
// 2. FILE NAME GENERATION
// ======================================================

function createFileName(
  productName: string,
  extension: string,
  pageNumber?: number,
): string {
  const safeName = productName
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .toLowerCase();

  const baseName = safeName || "flyer";

  const pageSuffix = pageNumber
    ? `-page-${pageNumber}`
    : "";

  return `${baseName}-draft${pageSuffix}.${extension}`;
}

// ======================================================
// 3. HTML PREVIEW
// ======================================================

export async function generateFlyerHtmlPreview(
  input: FlyerRenderInput,
): Promise<FlyerHtmlPreviewResult> {
  return withRenderLimit(async () => {
    const context = await buildFlyerRenderContext(
      input.projectId,
      input.draftId,
      input.designId,
    );

    const html = renderFlyerHtml(context);

    const validation = await withRenderPage(
      html,
      async (page) => {
        return validateRenderedPage(page);
      },
    );

    await assertDesignStillCurrent(input);

    return {
      html,

      pageCount:
        context.designPlan.pages.length,

      validation,

      reviewRequired: true,
    };
  });
}

// ======================================================
// 4. VISUAL PREVIEW
// ======================================================

export async function generateFlyerImagePreview(
  input: FlyerPreviewInput,
): Promise<FlyerExportResult> {
  return renderFlyerFile(
    {
      ...input,

      format: "png",
    },
    false,
  );
}

// ======================================================
// 5. EXPORT FLYER
// ======================================================

export async function exportFlyer(
  input: FlyerExportInput,
): Promise<FlyerExportResult> {
  return renderFlyerFile(
    input,
    true,
  );
}

// ======================================================
// 6. SHARED RENDERING IMPLEMENTATION
// ======================================================

async function renderFlyerFile(
  input: FlyerExportInput,
  requireValidLayout: boolean,
): Promise<FlyerExportResult> {
  return withRenderLimit(async () => {
    const context = await buildFlyerRenderContext(
      input.projectId,
      input.draftId,
      input.designId,
    );

    const pageCount =
      context.designPlan.pages.length;

    if (
      input.format !== "pdf" &&
      (
        input.pageNumber === undefined ||
        !Number.isInteger(input.pageNumber) ||
        input.pageNumber < 1 ||
        input.pageNumber > pageCount
      )
    ) {
      throw new AppError(
        `Page number must be between 1 and ${pageCount}.`,
        400,
      );
    }

    const html = renderFlyerHtml(context);

    const result = await withRenderPage(
      html,

      async (page) => {
        await page.emulateMedia({
          media:
            input.format === "pdf"
              ? "print"
              : "screen",
        });

        const validation =
          await validateRenderedPage(page);

        if (requireValidLayout) {
          assertRenderedPageValid(validation);
        }

        let buffer: Buffer;

        let mimeType: string;

        let extension: string;

        switch (input.format) {
          case "pdf": {
            buffer = await exportFlyerPdf(page);

            mimeType = "application/pdf";

            extension = "pdf";

            break;
          }

          case "png": {
            buffer = await exportFlyerImage({
              page,

              pageNumber: input.pageNumber!,

              format: "png",
            });

            mimeType = "image/png";

            extension = "png";

            break;
          }

          case "jpeg": {
            buffer = await exportFlyerImage({
              page,

              pageNumber: input.pageNumber!,

              format: "jpeg",

              quality: input.quality ?? 95,
            });

            mimeType = "image/jpeg";

            extension = "jpg";

            break;
          }

          default: {
            throw new AppError(
              "Unsupported flyer export format.",
              400,
            );
          }
        }

        const fileName = createFileName(
          context.source.product.productName,

          extension,

          input.format === "pdf"
            ? undefined
            : input.pageNumber,
        );

        return {
          buffer,

          fileName,

          mimeType,

          format: input.format,

          pageCount,

          pageNumber:
            input.format === "pdf"
              ? null
              : input.pageNumber!,

          fileSize: buffer.length,

          validation,

          reviewRequired: true as const,
        };
      },
    );

    await assertDesignStillCurrent(input);

    return result;
  });
}