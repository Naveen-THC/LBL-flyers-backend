
import mammoth from "mammoth";

export interface ExtractedDocxDocument {
  fileName: string;
  text: string;
  totalWords: number;
}

export async function extractDocxText(
  fileBuffer: Buffer,
  fileName: string,
): Promise<ExtractedDocxDocument> {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new Error("DOCX file is empty.");
  }

  const result = await mammoth.extractRawText({
    buffer: fileBuffer,
  });

  const text = result.value.trim();

  if (!text) {
    throw new Error("No readable text found in DOCX file.");
  }

  const totalWords = text.split(/\s+/).filter(Boolean).length;

  return {
    fileName,
    text,
    totalWords,
  };
}
