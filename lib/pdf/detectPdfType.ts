
export type PDFType = "TEXT" | "SCANNED" | "MIXED";

export interface PDFPageInput {
  pageNumber: number;
  text: string;
  extractionMethod: "TEXT" | "OCR";
}

export interface PDFPageDetection {
  pageNumber: number;
  type: "TEXT" | "SCANNED";
  characterCount: number;
}

export interface PDFDetectionResult {
  type: PDFType;
  totalPages: number;
  textPages: number[];
  scannedPages: number[];
  pages: PDFPageDetection[];
}

/**
 * Count useful characters instead of whitespace.
 * A page with only a few printable characters may need OCR.
 */
export function getMeaningfulCharacterCount(text: string): number {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

export function isScannedPage(text: string): boolean {
  return getMeaningfulCharacterCount(text) < 20;
}

export function detectPdfType(
  inputPages: PDFPageInput[]
): PDFDetectionResult {
  if (inputPages.length === 0) {
    throw new Error("PDF contains no pages.");
  }

  const pages: PDFPageDetection[] = inputPages.map((page) => ({
    pageNumber: page.pageNumber,
    type:
      page.extractionMethod === "OCR"
        ? "SCANNED"
        : "TEXT",
    characterCount: getMeaningfulCharacterCount(page.text),
  }));

  const textPages = pages
    .filter((page) => page.type === "TEXT")
    .map((page) => page.pageNumber);

  const scannedPages = pages
    .filter((page) => page.type === "SCANNED")
    .map((page) => page.pageNumber);

  const type: PDFType =
    scannedPages.length === 0
      ? "TEXT"
      : textPages.length === 0
        ? "SCANNED"
        : "MIXED";

  return {
    type,
    totalPages: pages.length,
    textPages,
    scannedPages,
    pages,
  };
}
