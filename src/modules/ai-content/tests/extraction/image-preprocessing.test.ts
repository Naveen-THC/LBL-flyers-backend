
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { createCanvas } from "@napi-rs/canvas";
import { createWorker, PSM } from "tesseract.js";
import { preprocessImageForOcr } from "../../services/extraction/image-preprocessing.service";

async function testImagePreprocessing() {
  const pdfPath = path.resolve(
    process.cwd(),
    "test-files/poor-quality-scanned-test.pdf"
  );

  if (!fs.existsSync(pdfPath)) {
    throw new Error(`PDF file not found: ${pdfPath}`);
  }

  const pdfBuffer = fs.readFileSync(pdfPath);

  const { getDocument } = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );

  const loadingTask = getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;
  const worker = await createWorker("eng");

  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 3 });

    const canvas = createCanvas(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height)
    );

    const context = canvas.getContext("2d");

    try {
      await page.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        canvasContext: context as unknown as CanvasRenderingContext2D,
        viewport,
      }).promise;

      // A: Original image
      const originalImage = canvas.toBuffer("image/png");

      // B: Grayscale image
      const grayscaleImage =
        await preprocessImageForOcr(originalImage);

      // C: Grayscale + normalization + sharpening
      const enhancedImage = await sharp(originalImage)
        .greyscale()
        .normalize()
        .sharpen()
        .png()
        .toBuffer();

      const testCases = [
        { name: "A - Original", image: originalImage },
        { name: "B - Grayscale", image: grayscaleImage },
        { name: "C - Grayscale + Normalize + Sharpen", image: enhancedImage },
      ];

      console.log("\n========== OCR PREPROCESSING COMPARISON ==========");

      for (const testCase of testCases) {
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.AUTO,
        });

        const result = await worker.recognize(testCase.image);

        console.log(`\n========== ${testCase.name} ==========`);
        console.log("Image size:", testCase.image.length);
        console.log("OCR confidence:", result.data.confidence);
        console.log("Extracted text:");
        console.log(result.data.text.trim());
      }

      console.log("\n========== COMPARISON COMPLETE ==========");

    } finally {
      page.cleanup();
    }
  } finally {
    await worker.terminate();
    await loadingTask.destroy();
  }
}

testImagePreprocessing().catch((error) => {
  console.error("Preprocessing comparison failed:", error);
  process.exitCode = 1;
});
