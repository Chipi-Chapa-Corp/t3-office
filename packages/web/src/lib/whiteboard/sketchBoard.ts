import "./excalidrawAssets.ts";
import { convertToExcalidrawElements, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import type { Sketch, SketchResult, SketchWanted } from "@t3-office/protocol";
import { takePicture } from "./boardPicture.ts";
import { filesById, readElements, readFiles, tellElements, tellFile } from "./scene.ts";

const BESIDE = 100;

async function readSketch(sketch: Sketch): Promise<{ readonly skeleton: ExcalidrawElementSkeleton[]; readonly files: BinaryFileData[] }> {
  if ("elements" in sketch) return { skeleton: sketch.elements as unknown as ExcalidrawElementSkeleton[], files: [] };
  const { parseMermaidToExcalidraw } = await import("@excalidraw/mermaid-to-excalidraw");
  const { elements, files } = await parseMermaidToExcalidraw(sketch.mermaid as string);
  return { skeleton: elements as ExcalidrawElementSkeleton[], files: Object.values(files ?? {}) as BinaryFileData[] };
}

export async function sketchBoard({ drawing, elements, files }: Pick<SketchWanted, "drawing" | "elements" | "files">): Promise<SketchResult> {
  try {
    const { skeleton, files: newFiles } = await readSketch(drawing);
    const present = readElements(elements);
    await takePicture(convertToExcalidrawElements(skeleton), filesById(newFiles));
    const converted = convertToExcalidrawElements(skeleton);
    const shift = "mermaid" in drawing && present.length > 0 ? besides(getCommonBounds(present), getCommonBounds(converted)) : { x: 0, y: 0 };
    const placed = converted.map((element) => ({ ...element, x: element.x + shift.x, y: element.y + shift.y }));
    const all = readElements(tellElements([...present, ...placed]));
    const isNew = new Set(placed.map(({ id }) => id));
    return {
      elements: tellElements(all.filter(({ id }) => isNew.has(id))),
      files: newFiles.map(tellFile),
      picture: await takePicture(all, filesById([...readFiles(files), ...newFiles])),
    };
  } catch (error) {
    return { failure: String(error).slice(0, 400) };
  }
}

type Bounds = readonly [left: number, top: number, right: number, bottom: number];

function besides([, top, right]: Bounds, [left, newTop]: Bounds): { readonly x: number; readonly y: number } {
  return { x: right + BESIDE - left, y: top - newTop };
}
