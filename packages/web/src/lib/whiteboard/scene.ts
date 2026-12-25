import "./excalidrawAssets.ts";
import { restoreElements } from "@excalidraw/excalidraw";
import type { ExcalidrawElement, OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFileData, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { BoardElement, BoardFile } from "@t3-office/protocol";

export const readElements = (elements: readonly BoardElement[]): OrderedExcalidrawElement[] => restoreElements(elements as unknown as readonly ExcalidrawElement[], null);

export const tellElements = (elements: readonly ExcalidrawElement[]): BoardElement[] => elements as unknown as BoardElement[];

export const readFiles = (files: readonly BoardFile[]): BinaryFileData[] => files as readonly unknown[] as BinaryFileData[];

export const filesById = (files: readonly BinaryFileData[]): BinaryFiles => Object.fromEntries(files.map((file) => [file.id, file]));

export const tellFile = ({ id, mimeType, dataURL, created }: BinaryFileData): BoardFile => ({ id, mimeType, dataURL, created });
