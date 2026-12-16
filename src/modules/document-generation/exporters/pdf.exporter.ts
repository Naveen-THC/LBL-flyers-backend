import type { Page } from "playwright";

import { AppError } from "../../../shared/errors";

export async function exportFlyerPdf(
  page: Page,
): Promise<Buffer> {
  const pageCount = await page
    .locator(".flyer-page")
    .count();

  if (pageCount === 0) {
    throw new AppError(
      "No flyer pages are available for PDF export.",
      422,
    );
  }

  await page.emulateMedia({
    media: "print",
  });

  const buffer = await page.pdf({
    printBackground: true,

    preferCSSPageSize: true,

    displayHeaderFooter: false,

    scale: 1,

    margin: {
      top: "0mm",
      right: "0mm",
      bottom: "0mm",
      left: "0mm",
    },
  });

  if (buffer.length === 0) {
    throw new AppError(
      "PDF export generated an empty file.",
      500,
    );
  }

  return buffer;
}