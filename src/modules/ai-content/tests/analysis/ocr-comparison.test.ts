
import fs from "node:fs";
import path from "node:path";
import { createWorker, PSM } from "tesseract.js";

async function runOcrComparison() {
  const originalPath = path.resolve(
    process.cwd(),
    "test-files/scanned-sample.pdf"
  );

  if (!fs.existsSync(originalPath)) {
    throw new Error("Original PDF not found.");
  }

  // Load the PDF
  const { getDocument } = await import(
    "pdfjs-dist/legacy/build/pdf.mjs"
  );

  const loadingTask = getDocument({
    data: new Uint8Array(fs.readFileSync(originalPath)),
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;

  try {
    // Render the original PDF page
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 3 });

    const { createCanvas } = await import("@napi-rs/canvas");

    const canvas = createCanvas(
      Math.ceil(viewport.width),
      Math.ceil(viewport.height)
    );

    const context = canvas.getContext("2d");

    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;

    const originalImage = canvas.toBuffer("image/png");

    // Create Tesseract worker
    worker = await createWorker("eng");

    // Test different PSM modes
 const psmModes = [
  { name: "PSM 3 - Automatic", mode: PSM.AUTO },
  { name: "PSM 4 - Single Column", mode: PSM.SINGLE_COLUMN },
  { name: "PSM 6 - Single Block", mode: PSM.SINGLE_BLOCK },
];

console.log("\n========== OCR PSM COMPARISON ==========");

for (const psm of psmModes) {
  await worker.setParameters({
    tessedit_pageseg_mode: psm.mode,
  });

  const result = await worker.recognize(originalImage);

  console.log(`\n========== ${psm.name} ==========`);

  console.log("Confidence:", result.data.confidence);
  console.log("Text:", result.data.text);
}

    console.log("\n========== COMPARISON COMPLETE ==========");
  } finally {
    if (worker) {
      await worker.terminate();
    }

    await loadingTask.destroy();
  }
}

runOcrComparison().catch(console.error);

