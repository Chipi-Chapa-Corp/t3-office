import type { Look } from "@t3-office/protocol";
import { type Vec, along, blend, cross, mix, unit } from "../world/sculptor.ts";
import { type Body, EYE_HEIGHT, LASH_HEIGHT, NECK_BASE, SIDES, SMILE_HEIGHT, type Side, steps, torsoBind, turns } from "./anatomy.ts";
import { type Bind, type Form, type Ring, type Sheet, collapse, profile, rigid, smooth } from "./form.ts";

export const CROWN = 0.252;
const SKULL = profile([
  [-0.004, 0.022, 0.07, 0.004],
  [0.002, 0.044, 0.088, 0.024],
  [0.014, 0.064, 0.099, 0.046],
  [0.034, 0.084, 0.106, 0.07],
  [0.062, 0.101, 0.109, 0.092],
  [0.095, 0.111, 0.11, 0.108],
  [0.13, 0.114, 0.11, 0.115],
  [0.165, 0.111, 0.106, 0.115],
  [0.198, 0.099, 0.095, 0.104],
  [0.224, 0.079, 0.076, 0.084],
  [0.242, 0.052, 0.05, 0.056],
  [CROWN, 0.022, 0.021, 0.024],
]);

const HEAD = rigid("head");
const GAZE = rigid("gaze");
const FACE_LIGHT = 0xc9977a;
const LIP_LIGHT = 0xd08c7e;

function depthOf(skin: number): number {
  const light = ((skin >> 16) * 0.3 + ((skin >> 8) & 255) * 0.59 + (skin & 255) * 0.11) / 255;
  return smooth(0.36, 0.22, light);
}
const INK = 0x17131a;

export function headPoint(turn: number, height: number, lift: number): { readonly point: Vec; readonly out: Vec } {
  const [width, front, back] = SKULL(height) as [number, number, number];
  const middle = height < 0.03 ? (front - back) / 2 : 0;
  const [side, ahead] = [Math.sin(turn), Math.cos(turn)];
  const reach = ahead > 0 ? front - middle : back + middle;
  const crown = Math.max(0, (height - 0.13) / 0.122);
  const out = unit([side * (1 - 0.75 * crown), crown, ahead * (1 - 0.75 * crown)]);
  return { point: along([side * width, NECK_BASE + height, middle + ahead * reach], out, lift), out };
}

export function onFace(x: number, height: number): { readonly point: Vec; readonly out: Vec } {
  const [width] = SKULL(height) as [number];
  const spot = (across: number, up: number) => headPoint(Math.asin(Math.max(-1, Math.min(1, across / (SKULL(up)[0]!)))), up, 0).point;
  const point = headPoint(Math.asin(x / width), height, 0).point;
  const [left, right, low, high] = [spot(x - 0.002, height), spot(x + 0.002, height), spot(x, height - 0.002), spot(x, height + 0.002)];
  const across: Vec = [right[0] - left[0], right[1] - left[1], right[2] - left[2]];
  const up: Vec = [high[0] - low[0], high[1] - low[1], high[2] - low[2]];
  return { point, out: unit(cross(across, up)) };
}

type Paint = Omit<Sheet, "rings">;

function spot(form: Form, x: number, height: number, size: readonly [number, number], lift: number, paint: Paint, tilt = 0, segments = 16, lid = 1): void {
  const rings = ([[1, -0.003], [0.94, lift * 0.75], [0.6, lift]] as const).map(([scale, raised]): Ring =>
    turns(segments).map((turn) => {
      const [u, v] = [Math.cos(turn) * size[0] * scale, Math.min(lid, Math.sin(turn)) * size[1] * scale];
      const { point, out } = onFace(x + u * Math.cos(tilt) - v * Math.sin(tilt), height + u * Math.sin(tilt) + v * Math.cos(tilt));
      return along(point, out, raised);
    }),
  );
  form.sheet({ ...paint, rings: [...rings, collapse(rings.at(-1)!)] });
}

export function stroke(form: Form, path: readonly (readonly [number, number])[], width: number, lift: number, paint: Paint): void {
  const hits = path.map(([x, height]) => onFace(x, height));
  const last = path.length - 1;
  form.tube(
    hits.map(({ point, out }) => along(point, out, lift * 0.4)),
    path.map((_, i) => width * Math.sin(Math.PI * (0.12 + (0.76 * i) / last))),
    6,
    paint,
    lift / width,
    hits.map(({ out }) => out),
  );
}

const EYE_SHAPES: Readonly<Record<Look["eyeShape"], { readonly size: readonly [number, number]; readonly tilt: number; readonly lid: number }>> = {
  round: { size: [0.0205, 0.0215], tilt: 0, lid: 1 },
  almond: { size: [0.0215, 0.0185], tilt: 0.12, lid: 1 },
  sleepy: { size: [0.021, 0.0205], tilt: 0, lid: 0.45 },
  wide: { size: [0.0225, 0.0235], tilt: 0, lid: 1 },
};

const BROWS: Readonly<Record<Look["brows"], { readonly width: number; readonly curve: number; readonly rise: number }>> = {
  soft: { width: 0.0045, curve: 9, rise: 0 },
  straight: { width: 0.005, curve: 3, rise: -0.003 },
  arched: { width: 0.0042, curve: 17, rise: 0.004 },
  thick: { width: 0.0074, curve: 9, rise: 0.001 },
};

const LID_WIDTH = 1.12;

function makeEye(form: Form, side: Side, look: Look, skin: Paint): void {
  const { size, tilt, lid } = EYE_SHAPES[look.eyeShape];
  const [x, height] = [side * 0.0415, EYE_HEIGHT];
  const inward = x - side * 0.0015;
  const paint = (color: number): Paint => ({ color, fabric: "gloss", bind: GAZE });
  const top = size[1] * lid;
  spot(form, x, height, size, 0.0022, { ...paint(0xfbfaf6), bind: HEAD }, side * tilt, 18, lid);
  spot(form, inward, height - 0.001, [0.0152, size[1] * 0.86], 0.0034, paint(look.eyes), 0, 16, lid);
  spot(form, inward, height - 0.001, [0.0088, size[1] * 0.53], 0.0044, paint(INK), 0, 12, Math.min(1, lid * 1.7));
  spot(form, x + 0.0045, height + top * 0.36, [0.0044, 0.0048], 0.0056, { color: 0xffffff, fabric: "glow", bind: GAZE }, 0, 8);
  spot(form, x - 0.0055, height - 0.0095, [0.0022, 0.0025], 0.0052, { color: 0xffffff, fabric: "glow", bind: GAZE }, 0, 6);
  const lashOver = (across: number) => top - 0.001 - (lid < 1 ? 9 : 24) * (across - 0.001) ** 2 + across * tilt * 1.2;
  const columns = [-0.021, -0.014, -0.007, 0, 0.008, 0.016, 0.0235];
  const lash = columns.map((across): [number, number] => [x + side * across, height + lashOver(across)]);
  const middle = (top - size[1]) / 2;
  const closing = ([at]: Vec): Bind => ["head", "lashes", (lashOver(side * (at - x)) - middle) / LASH_HEIGHT];
  stroke(form, lash, 0.0036, 0.0045, { color: INK, bind: closing });
  const above = (up: number, bend: number, lift: number) =>
    columns.map((column) => {
      const across = column * LID_WIDTH;
      const { point, out } = onFace(x + side * across, height + lashOver(across) + up + bend * across ** 2);
      return along(point, out, lift);
    });
  const [crease, edge] = [above(0.0045, 9, 0.005), above(0.0015, 0, 0.0055)];
  form.sheet({ ...skin, rings: [edge, crease], bind: (point) => (edge.includes(point) ? closing(point) : HEAD), isOpen: true });
  const { width, curve, rise } = BROWS[look.brows];
  const brow = [-0.021, -0.013, -0.005, 0.003, 0.011, 0.019, 0.026].map((across): [number, number] => [
    x + side * across,
    height + 0.0425 + rise - curve * (across - 0.003) ** 2,
  ]);
  stroke(form, brow, width, 0.0045, { color: blend(look.hairColor, 0x2a1d18, 0.35), fabric: "hair", bind: HEAD });
}

const NOSES: Readonly<Record<Look["nose"], { readonly size: Vec; readonly height: number; readonly bridge: number }>> = {
  button: { size: [0.012, 0.0125, 0.0115], height: 0.081, bridge: 0 },
  straight: { size: [0.0115, 0.0115, 0.0135], height: 0.078, bridge: 0.0062 },
  broad: { size: [0.0185, 0.0125, 0.013], height: 0.078, bridge: 0.0066 },
  long: { size: [0.0125, 0.0125, 0.0165], height: 0.073, bridge: 0.0075 },
};

function makeNose(form: Form, look: Look, skin: Paint): void {
  const { size, height, bridge } = NOSES[look.nose];
  form.ball([0, NECK_BASE + height, 0.111], size, 7, 12, skin);
  if (bridge === 0) return;
  const path = steps(height + 0.004, 0.124, 4).map((h, i): Vec => {
    const { point } = onFace(0, h);
    return [0, point[1], point[2] + mix(size[2] * 0.42, -0.002, i / 4)];
  });
  form.tube(path, [1, 0.92, 0.82, 0.72, 0.5].map((share) => bridge * share), 8, skin);
}

const FRECKLES = [[0.03, 0.083], [0.045, 0.0885], [0.059, 0.082], [0.038, 0.0745], [0.052, 0.0745], [0.067, 0.0745], [0.0205, 0.0885], [0.009, 0.094], [0.029, 0.0675], [0.06, 0.0675]] as const;

function makeBeard(form: Form, look: Look): void {
  const paint: Paint = { color: blend(look.hairColor, 0x000000, 0.08), fabric: "hair", bind: HEAD };
  if (look.facialHair === "none") return;
  if (look.facialHair === "moustache" || look.facialHair === "goatee" || look.facialHair === "fullBeard") {
    for (const side of SIDES) {
      stroke(form, [[side * 0.001, 0.0655], [side * 0.01, 0.0665], [side * 0.02, 0.0635], [side * 0.029, 0.057], [side * 0.036, 0.0505]], 0.0068, 0.0085, paint);
    }
  }
  if (look.facialHair === "moustache") return;
  if (look.facialHair === "goatee") {
    spot(form, 0, 0.0235, [0.021, 0.0165], 0.011, paint, 0, 14);
    return;
  }
  const isStubble = look.facialHair === "stubble";
  const thick = isStubble ? 0.0012 : look.facialHair === "beard" ? 0.0095 : 0.017;
  const reach = 1.62;
  const topOf = (turn: number) => mix(0.034, 0.112, Math.min(1, Math.abs(turn) / reach) ** 1.5);
  const columns = turns(25, -reach, reach);
  const rows = steps(0, 1, 7).map((share) =>
    columns.map((turn) => {
      const height = mix(-0.003, topOf(turn), share);
      const edge = Math.min(1, share * 6, (1 - share) * 5) * Math.min(1, (reach - Math.abs(turn)) * 5 + 0.05);
      const hang = look.facialHair === "fullBeard" ? 0.02 * (1 - share) ** 2 * Math.cos(turn / 1.2) : 0;
      const { point } = headPoint(turn, height, thick * Math.sqrt(edge) - 0.0012 * (1 - edge));
      return [point[0], point[1] - hang, point[2] + hang * 0.3] as Vec;
    }),
  );
  const color = isStubble ? blend(look.skin, look.hairColor, 0.34) : paint.color;
  form.sheet({ ...paint, color, fabric: isStubble ? "skin" : "hair", rings: rows, isOpen: true });
  if (!isStubble) form.sheet({ ...paint, rings: [rows[0]!, columns.map((turn) => headPoint(turn, 0.004, -0.012).point)], isOpen: true });
}

function makeGlasses(form: Form, look: Look): void {
  if (look.glasses === "none") return;
  const isSun = look.glasses === "sun";
  const frame: Paint = { color: isSun ? 0x22252c : look.glasses === "round" ? 0xb98546 : 0x24304a, fabric: "gloss", bind: HEAD };
  const [wide, tall, squareness] = look.glasses === "round" ? [0.029, 0.028, 1] : [0.0315, 0.0235, 0.62];
  const front = NECK_BASE + 0.112;
  for (const side of SIDES) {
    const rim = turns(22).map((turn): Vec => {
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const x = side * 0.0425 + Math.sign(c) * Math.abs(c) ** squareness * wide;
      return [x, front + Math.sign(s) * Math.abs(s) ** squareness * tall, 0.1255 - Math.max(0, Math.abs(x) - 0.03) * 0.3];
    });
    const closed = [...rim, rim[0]!, rim[1]!];
    form.tube(closed, closed.map(() => (isSun ? 0.0042 : 0.0029)), 6, frame);
    if (isSun) form.sheet({ rings: [rim, collapse(rim).map(([x, y, z]): Vec => [x, y, z + 0.003])], color: 0x2c3140, fabric: "gloss", bind: HEAD });
    const hinge: Vec = [side * (0.0425 + wide), front + 0.006, 0.1125];
    form.tube([hinge, [side * 0.113, front + 0.007, 0.075], [side * 0.1215, front + 0.004, 0.01], [side * 0.119, front - 0.012, -0.012]], [0.003, 0.003, 0.0028, 0.0026], 6, frame);
  }
  const [gap, arch] = [0.0425 - wide, look.glasses === "round" ? 0.005 : 0.009];
  form.tube([[-gap, front + arch, 0.1255], [0, front + arch + 0.004, 0.1285], [gap, front + arch, 0.1255]], [0.0028, 0.0028, 0.0028], 6, frame);
}

export function makeHead(form: Form, body: Body): void {
  const { look } = body;
  const flush = blend(look.skin, 0xc8553d, 0.16 + 0.12 * depthOf(look.skin));
  const skin: Paint = { color: look.skin, fabric: "skin", bind: HEAD };
  const skull = [...steps(-0.004, 0.034, 4), ...steps(0.034, CROWN, 12).slice(1)].map((height) => turns(28).map((turn) => headPoint(turn, height, 0).point));
  const depth = depthOf(look.skin);
  const lit = (share: number) => blend(look.skin, FACE_LIGHT, share * depth);
  const faceLight = (column: number) => Math.max(0, Math.cos((column / 28) * Math.PI * 2)) ** 2;
  form.sheet({ ...skin, rings: [collapse(skull[0]!), ...skull, collapse(skull.at(-1)!)], color: (_ring, column) => lit(0.42 * faceLight(column)) });
  form.sheet({
    ...skin,
    bind: torsoBind,
    rings: ([[1.27, 0.062], [1.315, 0.053], [1.35, 0.049], [1.395, 0.048], [1.432, 0.051]] as const).map(([height, r]) =>
      turns(16).map((turn): Vec => [Math.sin(turn) * r * body.limbs ** 0.5, height, Math.cos(turn) * r * body.limbs ** 0.5 - 0.01]),
    ),
  });
  makeNose(form, look, { ...skin, color: blend(lit(0.6), flush, 0.35 * (1 - depth)) });
  for (const side of SIDES) {
    makeEye(form, side, look, { ...skin, color: lit(0.36) });
    spot(form, side * 0.066, 0.074, [0.0155, 0.0088], 0.0006, { ...skin, color: flush }, 0, 12);
    if (look.hair !== "hijab") {
      form.ball([side * 0.116, NECK_BASE + 0.101, -0.012], [0.0126, 0.03, 0.0216], 8, 12, skin);
      form.ball([side * 0.1235, NECK_BASE + 0.103, -0.008], [0.0072, 0.018, 0.0112], 6, 8, { ...skin, color: flush });
    }
    const count = look.freckles === "none" ? 0 : look.freckles === "light" ? 5 : FRECKLES.length;
    for (const [x, height] of FRECKLES.slice(0, count)) {
      spot(form, side * x + 0.001, height, [0.0019, 0.0017], 0.0014, { ...skin, color: blend(look.skin, 0x7a4326, 0.42) }, 0, 6);
    }
  }
  const smile = ([[-0.026, 0.056], [-0.016, 0.0495], [-0.004, 0.047], [0.009, 0.0475], [0.019, 0.0515], [0.027, 0.058]] as const).map(
    ([x, height]): [number, number] => [x, height - 0.006],
  );
  stroke(form, smile, 0.0027, 0.003, { color: blend(blend(look.skin, 0x5c1f1c, 0.68), LIP_LIGHT, depth * 0.9), fabric: "skin", bind: rigid("smile") });
  spot(form, 0.001, 0.046, [0.0235, 0.014], 0.0075, { color: 0x7e3732, bind: rigid("mouth") });
  spot(form, 0, 0.04, [0.011, 0.005], 0.0095, { color: 0xd9796f, bind: rigid("mouth") }, 0, 10);
  makeBeard(form, look);
  makeGlasses(form, look);
}
