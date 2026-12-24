import { hoist } from "./canal.ts";
import { type House, isTouching } from "./house.ts";
import { BLANK, type Finish } from "../masonry.ts";
import { surround, WHITE } from "./ornaments.ts";
import { type Ends, pitched } from "../roofs.ts";
import type { Site } from "../site.ts";

type Profile = readonly (readonly [half: number, up: number])[];
const THICK = 0.34;
const CROWNS = { step: ["step", "spout"], bell: ["bell", "neck"] } as const;

function attic(site: Site, house: House, y: number): void {
  const opening = { x: 0, y, w: 0.86, h: 1.2, arch: 0.2 };
  const { stone, trim } = site;
  if (house.character < 0.5) stone.upright(-0.43, 0.43, y, y + 1.2, 0.045, { kind: "planks", color: house.shutter });
  else site.glaze(opening, 0.045, { width: 2.2, sill: 0.9, seed: house.rnd() }, house.glazing, WHITE);
  surround(site, opening, 0.11, 0.09);
  stone.relief(0, y - 0.1, 1.2, 0.1, 0.16, trim);
  hoist(site, y + 1.5);
}

function silhouette({ stone, trim }: Site, { finish }: House, w: number, y: number, profile: Profile): void {
  const front: Finish = { ...finish, plan: BLANK };
  for (let i = 1; i < profile.length; i += 1) {
    const [[a, from], [b, to]] = [profile[i - 1]!, profile[i]!];
    const [low, high] = [y + from, y + to];
    if (to > from) {
      stone.face([[-a, low, 0.02], [a, low, 0.02], [b, high, 0.02], [-b, high, 0.02]], [[w / 2 - a, from], [w / 2 + a, from], [w / 2 + b, to], [w / 2 - b, to]], [w, 99], front);
      stone.quad([a, low, -THICK], [-a, low, -THICK], [-b, high, -THICK], [b, high, -THICK], front.kind, front.color, BLANK);
    }
    for (const side of [-1, 1]) {
      stone.quad([side * a, low, 0.02], [side * a, low, -THICK], [side * b, high, -THICK], [side * b, high, 0.02], "plain", trim);
      if (to > from) stone.beam([side * a, low], [side * b, high], 0.15, 0.09, trim, 0.02);
    }
  }
}

function crest({ stone, trim }: Site, half: number, y: number, isRound: boolean): void {
  stone.box(0, y, -0.16, half * 2 + 0.3, 0.14, 0.58, trim);
  const rise = isRound ? [[1, 0], [0.86, 0.26], [0.5, 0.44], [0, 0.5]] : [[1, 0], [0, 0.46]];
  for (let i = 1; i < rise.length; i += 1) {
    const [[a, from], [b, to]] = [rise[i - 1]!, rise[i]!] as [[number, number], [number, number]];
    const [ax, bx, low, high] = [a * (half + 0.1), b * (half + 0.1), y + 0.14 + from, y + 0.14 + to];
    for (const z of [0.08, -0.3]) stone.quad([-ax, low, z], [ax, low, z], [bx, high, z], [-bx, high, z], "plain", trim);
    for (const side of [-1, 1]) stone.quad([side * ax, low, 0.08], [side * bx, high, 0.08], [side * bx, high, -0.3], [side * ax, low, -0.3], "plain", trim);
  }
}

function scroll({ stone, trim }: Site, side: number, x: number, y: number, w: number, h: number): void {
  const curve = Array.from({ length: 6 }, (_, i) => {
    const angle = (i / 5) * (Math.PI / 2);
    return [x + side * w * (1 - Math.sin(angle)), y + h * (1 - Math.cos(angle))] as const;
  });
  for (let i = 1; i < curve.length; i += 1) {
    const [a, b] = [curve[i - 1]!, curve[i]!];
    stone.quad([x, a[1], 0.07], [...a, 0.07], [...b, 0.07], [x, b[1], 0.07], "plain", trim);
    stone.quad([...a, 0.07], [...a, -0.22], [...b, -0.22], [...b, 0.07], "plain", trim);
  }
  stone.tube(x + side * w * 0.78, y + 0.02, -0.02, 0.2, 0.15, 0.15, 8, trim);
}

export function dutchGable(site: Site, house: House, family: "step" | "bell", y: number): void {
  const { b, lot, character } = house;
  const { w, d } = b;
  const { stone, trim } = site;
  const half = w / 2;
  const crown = CROWNS[family][character < 0.5 ? 0 : 1];
  const ends: Ends = { left: !isTouching(lot.left), right: !isTouching(lot.right) };
  pitched(site, { w: w - 0.1, d }, y, house.rnd, crown === "spout" ? 0.52 : 0.44, ends);
  stone.relief(0, y - 0.08, w, 0.16, 0.13, trim);
  if (crown === "step") {
    const [steps, rise] = [5, 0.6];
    const widths = Array.from({ length: steps }, (_, i) => half * (1 - i / (steps + 0.3)));
    silhouette(site, house, w, y, widths.flatMap((at, i) => [[at, i * rise], [at, (i + 1) * rise]] as const));
    widths.forEach((at, i) => {
      const next = widths[i + 1] ?? 0;
      const top = y + (i + 1) * rise;
      if (next === 0) stone.box(0, top, -0.16, at * 2 + 0.14, 0.09, 0.5, trim);
      else for (const side of [-1, 1]) stone.box(side * (at + next) / 2, top, -0.16, at - next + 0.14, 0.09, 0.5, trim);
    });
    stone.tube(0, y + steps * rise + 0.09, -0.16, 0.34, 0.12, 0.04, 6, trim);
  } else if (crown === "bell") {
    silhouette(site, house, w, y, [[half, 0], [half * 0.98, 0.3], [half * 0.84, 0.62], [half * 0.66, 0.95], [half * 0.55, 1.4], [half * 0.5, 1.9], [half * 0.5, 2.35]]);
    crest(site, half * 0.5, y + 2.35, false);
  } else if (crown === "neck") {
    const neck = half * 0.46;
    silhouette(site, house, w, y, [[half, 0], [half, 0.42], [neck, 0.42], [neck, 2.75]]);
    for (const side of [-1, 1]) {
      stone.box(side * (half + neck) / 2, y + 0.42, -0.16, half - neck + 0.1, 0.1, 0.5, trim);
      scroll(site, side, side * neck, y + 0.52, half - neck - 0.16, 1.5);
      stone.relief(side * (neck - 0.13), y + 0.42, 0.2, 2.33, 0.08, trim, 0.02);
    }
    crest(site, neck, y + 2.75, true);
  } else {
    silhouette(site, house, w, y, [[half, 0], [half, 0.3], [0.5, half * 1.16], [0.5, half * 1.16 + 0.55]]);
    stone.box(0, y + half * 1.16 + 0.55, -0.16, 1.2, 0.12, 0.52, trim);
  }
  attic(site, house, y + 0.62);
}
