
import sharp from "sharp";

export async function preprocessImageForOcr(
  imageBuffer: Buffer
): Promise<Buffer> {
  if (!imageBuffer || imageBuffer.length === 0) {
    throw new Error("Image buffer is empty.");
  }

  const processedImage = await sharp(imageBuffer)
    .greyscale()
    .png()
    .toBuffer();

  return processedImage;
}
