import "./excalidrawAssets.ts";
import { exportToCanvas, getCommonBounds, getNonDeletedElements } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { BOARD, type BoardPicture } from "@t3-office/protocol";

const MARGIN = 40;
const PADDING = 10;
const QUALITY = 0.86;
const BOLD = 0.9;
const STROKES = [[0, 0], [BOLD, 0], [-BOLD, 0], [0, BOLD], [0, -BOLD]] as const;
const RATIO = BOARD.width / BOARD.height;

export interface Region {
  readonly x: number;
  readonly y: number;
  readonly width: number;
}

export function regionOf(elements: readonly ExcalidrawElement[]): Region {
  if (elements.length === 0) return { x: 0, y: 0, width: BOARD.width };
  const [left, top, right, bottom] = getCommonBounds(elements);
  if (left >= 0 && top >= 0 && right <= BOARD.width && bottom <= BOARD.height) return { x: 0, y: 0, width: BOARD.width };
  const width = Math.max(BOARD.width, right - left + MARGIN * 2, (bottom - top + MARGIN * 2) * RATIO);
  return { x: (left + right - width) / 2, y: (top + bottom - width / RATIO) / 2, width };
}

async function encode(page: HTMLCanvasElement): Promise<string> {
  const blob = await new Promise<Blob | null>((resolve) => page.toBlob(resolve, "image/webp", QUALITY));
  const reader = new FileReader();
  return new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error!);
    reader.readAsDataURL(blob!);
  });
}

export async function takePicture(all: readonly ExcalidrawElement[], files: BinaryFiles): Promise<BoardPicture | null> {
  const elements = getNonDeletedElements(all);
  if (elements.length === 0) return null;
  const region = regionOf(elements);
  const scale = BOARD.width / region.width;
  const [left, top] = getCommonBounds(elements);
  const drawn: HTMLCanvasElement = await exportToCanvas({
    elements,
    files,
    appState: { exportBackground: false },
    exportPadding: PADDING,
    getDimensions: (width: number, height: number) => ({ width: Math.ceil(width * scale), height: Math.ceil(height * scale), scale }),
  });
  const page = Object.assign(document.createElement("canvas"), { width: BOARD.width, height: BOARD.height });
  const ctx = page.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, BOARD.width, BOARD.height);
  for (const [right, down] of STROKES) ctx.drawImage(drawn, (left - PADDING - region.x) * scale + right, (top - PADDING - region.y) * scale + down);
  return { ...region, image: await encode(page) };
}
