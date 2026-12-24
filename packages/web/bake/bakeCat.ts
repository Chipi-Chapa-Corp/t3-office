import { MeshoptSimplifier } from "meshoptimizer";
import { sewCat } from "../src/lib/cat/sewCat.ts";
import { type CatForms, packCat } from "../src/lib/cat/catPack.ts";
import { CAT_BONES } from "../src/lib/cat/anatomy.ts";
import { FABRICS, type PackedFigure } from "../src/lib/people/form.ts";

const NEAR_TRIANGLES = 9_900;
const FAR_TRIANGLES = 1_400;
const WEIGHTS = [0.6, 0.6, 0.6, 1.8, 1.8, 1.8];

const EYE_FABRICS = [FABRICS.indexOf("gloss"), FABRICS.indexOf("glow")];
const WHOLE_BONES = [CAT_BONES.indexOf("lids"), CAT_BONES.indexOf("bun")];

function smoothestOf(tone: Uint8Array, skin: Uint8Array): Uint8Array {
  return Uint8Array.from({ length: tone.length / 4 }, (_, v) => (EYE_FABRICS.includes(tone[v * 4 + 3]!) || WHOLE_BONES.includes(skin[v * 4]!) ? 1 : 0));
}

function simplify({ position, normal, tone, skin, cloth, index }: PackedFigure, triangles: number, isRough: boolean): PackedFigure {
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
  const [places, used] = MeshoptSimplifier.compactMesh(kept);
  const gather = <T extends Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer>>(from: T, to: T, size: number): T => {
    places.forEach((place, v) => {
      if (place < used) for (let i = 0; i < size; i += 1) to[place * size + i] = from[v * size + i]!;
    });
    return to;
  };
  return {
    position: gather(position, new Int16Array(used * 4), 4),
    normal: gather(normal, new Int8Array(used * 4), 4),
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
