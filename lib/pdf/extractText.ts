
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";

import {
  createPDFOCRWorker,
  recognizePDFPage,
  type OCRProgress,
} from "./ocr";

import {
  detectPdfType,
  isScannedPage,
} from "./detectPdfType";

// PDF.js Worker Configuration
pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.mjs";

export interface PositionedTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedPdfPage {
  pageNumber: number;
  text: string;
  lines: string[];
  items: PositionedTextItem[];
  extractionMethod: "TEXT" | "OCR";
  confidence: number | null;
}

export interface PdfTextExtractionResult {
  totalPages: number;
  pages: ExtractedPdfPage[];
  fullText: string;
  ocrPages: number[];
  pdfType: "TEXT" | "SCANNED" | "MIXED";
}

export interface PDFExtractionOptions {
  onProgress?: (progress: {
    pageNumber: number;
    totalPages: number;
    status: string;
    progress: number;
  }) => void;

  onOCRProgress?: (progress: OCRProgress) => void;
}

interface PDFTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
}

interface PDFTextRow {
  y: number;
  items: PositionedTextItem[];
}

function isPDFTextItem(item: unknown): item is PDFTextItem {
  if (!item || typeof item !== "object") {
    return false;
  }

  const value = item as Record<string, unknown>;

  return (
    typeof value.str === "string" &&
    Array.isArray(value.transform) &&
    typeof value.width === "number" &&
    typeof value.height === "number"
  );
}

// Extract text and preserve its original PDF position.
function extractPositionedItems(
  contentItems: unknown[]
): PositionedTextItem[] {
  return contentItems
    .filter(isPDFTextItem)
    .map((item) => ({
      text: item.str.trim(),
      x: item.transform[4],
      y: -item.transform[5],
      width: item.width,
      height: item.height,
    }))
    .filter((item) => item.text.length > 0);
}

// Group positioned words into horizontal rows.
function groupItemsIntoRows(
  items: PositionedTextItem[]
): PDFTextRow[] {
  const sortedItems = [...items].sort(
    (a, b) => a.y - b.y || a.x - b.x
  );

  const rows: PDFTextRow[] = [];

  for (const item of sortedItems) {
    const tolerance = Math.max(
      2,
      Math.min(5, item.height * 0.4)
    );

    let matchedRow = rows.find(
      (row) => Math.abs(row.y - item.y) <= tolerance
    );

    if (!matchedRow) {
      matchedRow = {
        y: item.y,
        items: [],
      };

      rows.push(matchedRow);
    }

    matchedRow.items.push(item);

    matchedRow.y =
      matchedRow.items.reduce(
        (sum, current) => sum + current.y,
        0
      ) / matchedRow.items.length;
  }

  return rows
    .sort((a, b) => a.y - b.y)
    .map((row) => ({
      ...row,
      items: row.items.sort((a, b) => a.x - b.x),
    }));
}

function getPageLines(
  rows: PDFTextRow[]
): string[] {
  return rows
    .map((row) =>
      row.items
        .map((item) => item.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
    )
    .filter(Boolean);
}

async function renderPageToCanvas(
  page: Awaited<
    ReturnType<
      Awaited<
        ReturnType<typeof pdfjsLib.getDocument>["promise"]
      >["getPage"]
    >
  >
): Promise<HTMLCanvasElement> {
  const viewport = page.getViewport({ scale: 2 });

  const canvas = document.createElement("canvas");

  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error("Unable to create PDF rendering canvas.");
  }

  await page.render({
    canvas,
    canvasContext: context,
    viewport,
  }).promise;

  return canvas;
}

export async function extractPdfText(
  file: File,
  options: PDFExtractionOptions = {}
): Promise<PdfTextExtractionResult> {
  if (file.type !== "application/pdf") {
    throw new Error("Only PDF files are supported.");
  }

  if (file.size === 0) {
    throw new Error("The selected PDF file is empty.");
  }

  const arrayBuffer = await file.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
  });

  const pdf = await loadingTask.promise;

  const pages: ExtractedPdfPage[] = [];
  const ocrPages: number[] = [];

  let ocrWorker:
    | Awaited<ReturnType<typeof createPDFOCRWorker>>
    | null = null;

  try {
    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      options.onProgress?.({
        pageNumber,
        totalPages: pdf.numPages,
        status: "Reading PDF page",
        progress: 0,
      });

      const page = await pdf.getPage(pageNumber);

      const content = await page.getTextContent();

      const positionedItems = extractPositionedItems(
        content.items
      );

      const rows = groupItemsIntoRows(positionedItems);
      const lines = getPageLines(rows);
      const text = lines.join("\n");

      // TEXT PDF
      if (!isScannedPage(text)) {
        pages.push({
          pageNumber,
          text,
          lines,
          items: positionedItems,
          extractionMethod: "TEXT",
          confidence: null,
        });

        options.onProgress?.({
          pageNumber,
          totalPages: pdf.numPages,
          status: "Text extraction completed",
          progress: 1,
        });

        continue;
      }

      // SCANNED PDF
      options.onProgress?.({
        pageNumber,
        totalPages: pdf.numPages,
        status: "Rendering scanned page",
        progress: 0,
      });

      const canvas = await renderPageToCanvas(page);

      try {
        if (!ocrWorker) {
          ocrWorker = await createPDFOCRWorker(
            options.onOCRProgress
          );
        }

        const result = await recognizePDFPage(
          ocrWorker,
          canvas,
          2
        );

        const ocrLines = result.text
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);

        pages.push({
          pageNumber,
          text: result.text,
          lines: ocrLines,
          items: result.items,
extractionMethod: "OCR",
confidence: result.confidence,
        });

        ocrPages.push(pageNumber);
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }

      options.onProgress?.({
        pageNumber,
        totalPages: pdf.numPages,
        status: "OCR completed",
        progress: 1,
      });
    }

    const detection = detectPdfType(pages);

    const fullText = pages
      .map(
        (page) =>
          `--- Page ${page.pageNumber} (${page.extractionMethod}) ---\n${page.text}`
      )
      .join("\n\n");

    return {
      totalPages: pdf.numPages,
      pages,
      fullText,
      ocrPages,
      pdfType: detection.type,
    };
  } finally {
    if (ocrWorker) {
      await ocrWorker.terminate();
    }

    await pdf.destroy();
  }
}
