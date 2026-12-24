import { toColumns, toRows } from "../columns.ts";
import type { PackedFigure } from "../people/form.ts";

export const CAT_PACK = "models/cat.bin";
export interface CatForms {
  readonly near: PackedFigure;
  readonly far: PackedFigure;
}

const FORMS = ["near", "far"] as const;
const LAYOUT = [
  ["position", Int16Array, 4],
  ["cloth", Int16Array, 2],
  ["index", Uint16Array, 1],
  ["normal", Int8Array, 4],
  ["tone", Uint8Array, 4],
  ["skin", Uint8Array, 4],
] as const;

const aligned = (at: number) => Math.ceil(at / 4) * 4;

export function packCat(forms: CatForms): Uint8Array<ArrayBuffer> {
  const counts = FORMS.flatMap((form) => [forms[form].position.length / 4, forms[form].index.length]);
  const parts = [Uint32Array.from(counts), ...FORMS.flatMap((form) => LAYOUT.map(([name, , width]) => toColumns(forms[form][name], width)))].map(({ buffer, byteOffset, byteLength }) => new Uint8Array(buffer, byteOffset, byteLength));
  const padded = parts.map((part) => aligned(part.length));
  const pack = new Uint8Array(padded.reduce((sum, length) => sum + length, 0));
  let at = 0;
  parts.forEach((part, i) => {
    pack.set(part, at);
    at += padded[i]!;
  });
  return pack;
}

export function unpackCat(pack: ArrayBuffer): CatForms {
  const counts = new Uint32Array(pack, 0, FORMS.length * 2);
  let at = counts.byteLength;
  const read = (vertices: number, corners: number) =>
    Object.fromEntries(
      LAYOUT.map(([name, Numbers, size]) => {
        const numbers = new Numbers(pack, at, name === "index" ? corners : vertices * size);
        at = aligned(at + numbers.byteLength);
        return [name, toRows(numbers, size)];
      }),
    ) as unknown as PackedFigure;
  return { near: read(counts[0]!, counts[1]!), far: read(counts[2]!, counts[3]!) };
}
