import type { PackedKit, PackedModel } from "./kitFormat.ts";

const PARTS = 4;
const AXES = 3;

export interface ThinKit {
  readonly models: readonly PackedModel[];
  readonly position: Uint8Array<ArrayBuffer>;
  readonly normal: Uint8Array<ArrayBuffer>;
  readonly tone: Uint8Array<ArrayBuffer>;
  readonly index: Uint8Array<ArrayBuffer>;
}

function fold(step: number): number {
  return step < 0 ? step * -2 - 1 : step * 2;
}

function unfold(folded: number): number {
  return folded & 1 ? -(folded + 1) / 2 : folded / 2;
}

export function thinKit({ models, position, normal, tone, index }: PackedKit): ThinKit {
  const vertices = position.length / PARTS;
  const thin = { models, position: new Uint8Array(vertices * AXES * 2), normal: new Uint8Array(normal.length), tone: new Uint8Array(tone.length), index: new Uint8Array(index.length * 3) };
  for (let axis = 0; axis < AXES; axis += 1) {
    const [low, high] = [axis * 2 * vertices, (axis * 2 + 1) * vertices];
    for (let i = 0, last = 0; i < vertices; i += 1) {
      const value = position[i * PARTS + axis]!;
      const folded = fold(((value - last) << 16) >> 16);
      thin.position[low + i] = folded;
      thin.position[high + i] = folded >> 8;
      last = value;
    }
  }
  for (let part = 0; part < PARTS; part += 1) {
    const start = part * vertices;
    for (let i = 0, lastNormal = 0, lastTone = 0; i < vertices; i += 1) {
      const at = i * PARTS + part;
      thin.normal[start + i] = normal[at]! - lastNormal;
      thin.tone[start + i] = tone[at]! - lastTone;
      lastNormal = normal[at]!;
      lastTone = tone[at]!;
    }
  }
  for (let i = 0, next = 0; i < index.length; i += 1) {
    const vertex = index[i]!;
    const folded = fold(next - vertex);
    thin.index[i] = folded;
    thin.index[index.length + i] = folded >> 8;
    thin.index[index.length * 2 + i] = folded >> 16;
    if (vertex >= next) next = vertex + 1;
  }
  return thin;
}

export function fillKit({ models, position: thinPosition, normal: thinNormal, tone: thinTone, index: thinIndex }: ThinKit): PackedKit {
  const vertices = thinNormal.length / PARTS;
  const corners = thinIndex.length / 3;
  const [position, normal, tone, index] = [new Int16Array(vertices * PARTS), new Int8Array(vertices * PARTS), new Uint8Array(vertices * PARTS), new Uint32Array(corners)];
  for (let axis = 0; axis < AXES; axis += 1) {
    const [low, high] = [axis * 2 * vertices, (axis * 2 + 1) * vertices];
    for (let i = 0, value = 0; i < vertices; i += 1) {
      value = ((value + unfold(thinPosition[low + i]! | (thinPosition[high + i]! << 8))) << 16) >> 16;
      position[i * PARTS + axis] = value;
    }
  }
  for (let part = 0; part < PARTS; part += 1) {
    const start = part * vertices;
    for (let i = 0, lastNormal = 0, lastTone = 0; i < vertices; i += 1) {
      const at = i * PARTS + part;
      lastNormal += thinNormal[start + i]!;
      lastTone += thinTone[start + i]!;
      normal[at] = lastNormal;
      tone[at] = lastTone;
    }
  }
  for (let i = 0, next = 0; i < corners; i += 1) {
    const vertex = next - unfold(thinIndex[i]! | (thinIndex[corners + i]! << 8) | (thinIndex[corners * 2 + i]! << 16));
    index[i] = vertex;
    if (vertex >= next) next = vertex + 1;
  }
  return { models, position, normal, tone, index };
}
