import type { Page } from "playwright";

import { AppError } from "../../../shared/errors";

export interface ExportFlyerImageInput {
  page: Page;

  pageNumber: number;

  format: "png" | "jpeg";

  quality?: number;
}

export async function exportFlyerImage(
  input: ExportFlyerImageInput,
): Promise<Buffer> {
  const {
    page,
    pageNumber,
    format,
    quality = 95,
  } = input;

  if (
    !Number.isInteger(pageNumber) ||
    pageNumber < 1
  ) {
    throw new AppError(
      "Invalid flyer page number.",
      400,
    );
  }

  if (
    format === "jpeg" &&
    (
      !Number.isInteger(quality) ||
      quality < 1 ||
      quality > 100
    )
  ) {
    throw new AppError(
      "JPEG quality must be between 1 and 100.",
      400,
    );
  }

  const pageCount = await page
    .locator(".flyer-page")
    .count();

  if (pageNumber > pageCount) {
    throw new AppError(
      `Page ${pageNumber} does not exist. The flyer contains ${pageCount} pages.`,
      400,
    );
  }

  await page.emulateMedia({
    media: "screen",
  });

  const flyerPage = page.locator(
    `.flyer-page[data-page-number="${pageNumber}"]`,
  );

  if ((await flyerPage.count()) !== 1) {
    throw new AppError(
      "The requested flyer page could not be identified.",
      422,
    );
  }

  await flyerPage.scrollIntoViewIfNeeded();

  const buffer = await flyerPage.screenshot({
    type: format,

    ...(format === "jpeg"
      ? { quality }
      : {}),

    animations: "disabled",

    omitBackground: false,

    scale: "device",

    timeout: 30_000,
  });

  if (buffer.length === 0) {
    throw new AppError(
      "Image export generated an empty file.",
      500,
    );
  }

  return buffer;
}