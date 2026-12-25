import { readFile } from "node:fs/promises";
import path from "node:path";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Group } from "three";
import { MODEL_PACKS, type ModelKey, type PackName } from "../src/lib/models/modelKeys.ts";
import { packModels } from "../src/lib/models/modelPack.ts";
import { shapeModel } from "../src/lib/models/modelShape.ts";

const MODELS_DIR = path.resolve(import.meta.dirname, "../public/models");

export async function readModel(key: ModelKey): Promise<Group> {
  const { buffer, byteOffset, byteLength } = await readFile(path.join(MODELS_DIR, `${key}.glb`));
  const { scene } = await new GLTFLoader().parseAsync(buffer.slice(byteOffset, byteOffset + byteLength) as ArrayBuffer, "");
  return shapeModel(scene);
}

export async function bakePack(name: PackName): Promise<Uint8Array> {
  const models = await Promise.all(MODEL_PACKS[name].map(async (key) => [key, await readModel(key)] as const));
  return packModels(new Map(models));
}
