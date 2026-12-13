
import { createWorker } from "tesseract.js";
import type { PositionedTextItem } from "./extractText";

export interface OCRResult {
  text: string;
  confidence: number;
  items: PositionedTextItem[];
}

export interface OCRProgress {
  status: string;
  progress: number;
}

interface OCRWord {
  text?: string;
  confidence?: number;
  bbox?: {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
}

interface OCRLine {
  words?: OCRWord[];
}

interface OCRBlock {
  paragraphs?: Array<{
    lines?: OCRLine[];
  }>;
}

interface OCRPageData {
  text?: string;
  confidence?: number;
  words?: OCRWord[];
  lines?: OCRLine[];
  blocks?: OCRBlock[];
}

export async function createPDFOCRWorker(
  onProgress?: (progress: OCRProgress) => void
) {
  return createWorker(
    ["eng", "hin"],
    1,
    {
      logger: (message) => {
        onProgress?.({
          status: message.status,
          progress: message.progress ?? 0,
        });
      },
    }
  );
}

export async function recognizePDFPage(
  worker: Awaited<ReturnType<typeof createPDFOCRWorker>>,
  image: HTMLCanvasElement,
  coordinateScale = 2
): Promise<OCRResult> {
  const result = await worker.recognize(image);

  // Adapt installed Tesseract.js result to a stable structure.
  const data = result.data as unknown as OCRPageData;

  const words: OCRWord[] = [];

  if (data.words?.length) {
    words.push(...data.words);
  } else if (data.lines?.length) {
    for (const line of data.lines) {
      words.push(...(line.words ?? []));
    }
  } else if (data.blocks?.length) {
    for (const block of data.blocks) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          words.push(...(line.words ?? []));
        }
      }
    }
  }

  const items: PositionedTextItem[] = words
    .filter((word) => {
      const box = word.bbox;

      return (
        typeof word.text === "string" &&
        word.text.trim().length > 0 &&
        typeof word.confidence === "number" &&
        word.confidence >= 20 &&
        !!box &&
        Number.isFinite(box.x0) &&
        Number.isFinite(box.y0) &&
        Number.isFinite(box.x1) &&
        Number.isFinite(box.y1)
      );
    })
    .map((word) => {
      const box = word.bbox!;

      return {
        text: word.text!.trim(),
        x: box.x0 / coordinateScale,
        y: -(box.y1 / coordinateScale),
        width: (box.x1 - box.x0) / coordinateScale,
        height: (box.y1 - box.y0) / coordinateScale,
      };
    })
    .filter(
      (item) => item.width > 0 && item.height > 0
    );

  return {
    text: data.text?.trim() ?? "",
    confidence: data.confidence ?? 0,
    items,
  };
}
