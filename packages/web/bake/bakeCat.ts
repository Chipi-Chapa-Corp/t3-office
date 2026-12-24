import { MeshoptSimplifier } from "meshoptimizer";
import { sewCat } from "../src/lib/cat/sewCat.ts";
import { type CatForms, packCat } from "../src/lib/cat/catPack.ts";
import { CAT_BONES } from "../src/lib/cat/anatomy.ts";
import { FABRICS, type PackedFigure } from "../src/lib/people/form.ts";

const NEAR_TRIANGLES = 13_000;
const FAR_TRIANGLES = 1_400;
const [FACE_MATTERS, FRONT_MATTERS] = [3, 2];
const WEIGHTS = [0.6, 0.6, 0.6, 1, 1, 1];

const EYE_FABRICS = [FABRICS.indexOf("gloss"), FABRICS.indexOf("glow")];
const WHOLE_BONES = [CAT_BONES.indexOf("lids"), CAT_BONES.indexOf("bun")];
const FACE_BONES = [CAT_BONES.indexOf("head"), CAT_BONES.indexOf("jaw"), CAT_BONES.indexOf("neck")];
const FRONT_BONES = (["chest", "leftArm", "leftForearm", "leftPaw", "rightArm", "rightForearm", "rightPaw"] as const).map((bone) => CAT_BONES.indexOf(bone));

function smoothestOf(tone: Uint8Array, skin: Uint8Array): Uint8Array {
  return Uint8Array.from({ length: tone.length / 4 }, (_, v) => (EYE_FABRICS.includes(tone[v * 4 + 3]!) || WHOLE_BONES.includes(skin[v * 4]!) ? 1 : 0));
}

function simplify({ position, normal, tone, skin, cloth, index }: PackedFigure, triangles: number, isRough: boolean): PackedFigure {
  const count = position.length / 4;
  const [points, traits] = [new Float32Array(count * 3), new Float32Array(count * WEIGHTS.length)];
  for (let v = 0; v < count; v += 1) {
    const care = FACE_BONES.includes(skin[v * 4]!) ? FACE_MATTERS : FRONT_BONES.includes(skin[v * 4]!) ? FRONT_MATTERS : 1;
    for (let axis = 0; axis < 3; axis += 1) {
      points[v * 3 + axis] = position[v * 4 + axis]! / 32767;
      traits[v * 6 + axis] = (normal[v * 4 + axis]! / 127) * care;
      traits[v * 6 + 3 + axis] = tone[v * 4 + axis]! / 255;
    }
  }
  const corners = Uint32Array.from(index);
  const [left] = MeshoptSimplifier.simplifyWithUpdate(corners, points, 3, traits, WEIGHTS.length, WEIGHTS, isRough ? null : smoothestOf(tone, skin), triangles * 3, 1, isRough ? ["Prune"] : []);
  const kept = corners.slice(0, left);
  const [places, used] = MeshoptSimplifier.compactMesh(kept);
  const gather = <T extends Int16Array<ArrayBuffer> | Int8Array<ArrayBuffer> | Uint8Array<ArrayBuffer>>(to: T, valueAt: (v: number, i: number) => number): T => {
    const size = to.length / used;
    places.forEach((place, v) => {
      if (place < used) for (let i = 0; i < size; i += 1) to[place * size + i] = valueAt(v, i);
    });
    return to;
  };
  const steepness = (v: number) => Math.hypot(traits[v * 6]!, traits[v * 6 + 1]!, traits[v * 6 + 2]!);
  return {
    position: gather(new Int16Array(used * 4), (v, i) => (i === 3 ? position[v * 4 + 3]! : Math.round(points[v * 3 + i]! * 32767))),
    normal: gather(new Int8Array(used * 4), (v, i) => (i === 3 ? normal[v * 4 + 3]! : Math.round((traits[v * 6 + i]! / steepness(v)) * 127))),
    tone: gather(new Uint8Array(used * 4), (v, i) => tone[v * 4 + i]!),
    skin: gather(new Uint8Array(used * 4), (v, i) => skin[v * 4 + i]!),
    cloth: gather(new Int16Array(used * 2), (v, i) => cloth[v * 2 + i]!),
    index: Uint16Array.from(kept),
  };
}

export async function carveCat(): Promise<CatForms> {
  await MeshoptSimplifier.ready;
  const whole = sewCat();
  return { near: simplify(whole, NEAR_TRIANGLES, false), far: simplify(whole, FAR_TRIANGLES, true) };
}

export const bakeCat = async (): Promise<Uint8Array<ArrayBuffer>> => packCat(await carveCat());
