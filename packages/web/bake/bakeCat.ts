import { MeshoptSimplifier } from "meshoptimizer";
import { sewCat } from "../src/lib/cat/sewCat.ts";
import { type CatForms, packCat } from "../src/lib/cat/catPack.ts";
import { CAT_BONES } from "../src/lib/cat/anatomy.ts";
import { FABRICS, type PackedFigure } from "../src/lib/people/form.ts";

const NEAR_TRIANGLES = 9_900;
const FAR_TRIANGLES = 1_400;
const SAME_SIDE = 0.5 * 127 ** 2;
const WEIGHTS = [0.6, 0.6, 0.6, 1.8, 1.8, 1.8];

const EYE_FABRICS = [FABRICS.indexOf("gloss"), FABRICS.indexOf("glow")];
const WHOLE_BONES = [CAT_BONES.indexOf("lids"), CAT_BONES.indexOf("bun")];

function smoothestOf(tone: Uint8Array, skin: Uint8Array): Uint8Array {
  return Uint8Array.from({ length: tone.length / 4 }, (_, v) => (EYE_FABRICS.includes(tone[v * 4 + 3]!) || WHOLE_BONES.includes(skin[v * 4]!) ? 1 : 0));
}

function averageNormals({ normal, index }: PackedFigure, kept: Uint32Array): Int8Array<ArrayBuffer> {
  const count = normal.length / 4;
  const [owners, firstEdge, nextEdge] = [new Int32Array(count).fill(-1), new Int32Array(count).fill(-1), new Int32Array(index.length)];
  for (let corner = 0; corner < index.length; corner += 1) {
    nextEdge[corner] = firstEdge[index[corner]!]!;
    firstEdge[index[corner]!] = corner;
  }
  const isSameSide = (a: number, b: number) => normal[a * 4]! * normal[b * 4]! + normal[a * 4 + 1]! * normal[b * 4 + 1]! + normal[a * 4 + 2]! * normal[b * 4 + 2]! > SAME_SIDE;
  const reached = [...new Set(kept)];
  for (const corner of reached) owners[corner] = corner;
  for (const from of reached) {
    for (let edge = firstEdge[from]!; edge >= 0; edge = nextEdge[edge]!) {
      const to = index[edge % 3 === 2 ? edge - 2 : edge + 1]!;
      if (owners[to]! >= 0 || !isSameSide(owners[from]!, to)) continue;
      owners[to] = owners[from]!;
      reached.push(to);
    }
  }
  const sums = new Float32Array(normal.length);
  owners.forEach((owner, v) => {
    if (owner >= 0) for (let axis = 0; axis < 3; axis += 1) sums[owner * 4 + axis]! += normal[v * 4 + axis]!;
  });
  return Int8Array.from(normal, (_, at) => {
    const start = at - (at % 4);
    return at % 4 === 3 ? normal[at]! : Math.round((sums[at]! / Math.max(1, Math.hypot(sums[start]!, sums[start + 1]!, sums[start + 2]!))) * 127);
  });
}

function simplify(whole: PackedFigure, triangles: number, isRough: boolean): PackedFigure {
  const { position, normal, tone, skin, cloth, index } = whole;
  const count = position.length / 4;
  const [points, traits] = [new Float32Array(count * 3), new Float32Array(count * WEIGHTS.length)];
  for (let v = 0; v < count; v += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      points[v * 3 + axis] = position[v * 4 + axis]! / 32767;
      traits[v * 6 + axis] = normal[v * 4 + axis]! / 127;
      traits[v * 6 + 3 + axis] = tone[v * 4 + axis]! / 255;
    }
  }
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(index), points, 3, traits, WEIGHTS.length, WEIGHTS, isRough ? null : smoothestOf(tone, skin), triangles * 3, 1, isRough ? ["Prune"] : []);
  const averaged = averageNormals(whole, kept);
  const [places, used] = MeshoptSimplifier.compactMesh(kept);
  const gather = <T extends Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer>>(from: T, to: T, size: number): T => {
    places.forEach((place, v) => {
      if (place < used) for (let i = 0; i < size; i += 1) to[place * size + i] = from[v * size + i]!;
    });
    return to;
  };
  return {
    position: gather(position, new Int16Array(used * 4), 4),
    normal: gather(averaged, new Int8Array(used * 4), 4),
    tone: gather(tone, new Uint8Array(used * 4), 4),
    skin: gather(skin, new Uint8Array(used * 4), 4),
    cloth: gather(cloth, new Int16Array(used * 2), 2),
    index: Uint16Array.from(kept),
  };
}

export async function carveCat(): Promise<CatForms> {
  await MeshoptSimplifier.ready;
  const whole = sewCat();
  return { near: simplify(whole, NEAR_TRIANGLES, false), far: simplify(whole, FAR_TRIANGLES, true) };
}

export const bakeCat = async (): Promise<Uint8Array<ArrayBuffer>> => packCat(await carveCat());
