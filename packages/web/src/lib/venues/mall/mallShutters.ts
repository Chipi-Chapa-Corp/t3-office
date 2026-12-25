import { Carver } from "../../world/carver.ts";
import { advanceOf, STROKES } from "../../world/lettering.ts";
import { type Placement, toWorldSpot } from "../../world/plan.ts";
import { blend, type Vec } from "../../world/sculptor.ts";
import { OAK, UP } from "../../world/shopJoinery.ts";
import { assetOf, frontOf, HEAD, HIGH, standsAt } from "./mallFronts.ts";
import { INSIDE, MALL, type Unit, UNITS } from "./mallPlan.ts";
import { PAINT } from "./mallStorey.ts";

const PAPER = 0xf6ecd6;
const NAVY = 0x2b3a57;
const CORAL = 0xd9553a;
const SLAT = 0.15;
const SET_BACK = 0.16;
const POSTER = { wide: 1.5, high: 1.9, up: 1.2, out: 0.14 } as const;
const STREET = { z: -0.55, window: 12.125, up: 1.8 } as const;

function rollDown(seed: number, wide: number, high: number, paint: number): Carver {
  const a = new Carver(seed, 0);
  const color = blend(paint, 0xffffff, 0.3);
  const rows = Math.round(high / SLAT);
  a.sheet(
    Array.from({ length: rows * 2 }, (_, i) => [-wide / 2, wide / 2].map((x): Vec => [x, SET_BACK + (i % 2 ? 0 : 0.035), (Math.ceil(i / 2) / rows) * high])),
    [0, 4, high / 2],
    (row) => ({ color: row % 2 ? blend(color, 0, 0.25) : color }),
  );
  a.box([wide, 0.07, 0.1], [0, SET_BACK - 0.02, 0.05], blend(color, 0, 0.45));
  return a;
}

function print(a: Carver, text: string, size: number, z: number, color: number, bold: number): void {
  let from = -([...text].reduce((sum, letter) => sum + advanceOf(letter), 0) - 0.22) / 2;
  for (const letter of text) {
    for (const stroke of STROKES[letter]!) {
      for (let i = 1; i < stroke.length; i += 1) {
        const [[ax, az], [bx, bz]] = [stroke[i - 1]!, stroke[i]!];
        const long = Math.hypot(bx - ax, bz - az) * size + bold;
        a.quad(long, bold, [(from + (ax + bx) / 2) * size, -0.008, z + ((az + bz) / 2 - 0.5) * size], color, { turn: [0, -Math.atan2(bz - az, bx - ax), 0] });
      }
    }
    from += advanceOf(letter);
  }
}

const facesStreet = ({ quad }: Unit) => quad.z1 === INSIDE.z1;

function poster(): Carver {
  const a = new Carver(3620, 0);
  const { wide, high } = POSTER;
  a.box([wide + 0.08, 0.05, high + 0.08], [0, 0.03, 0], OAK);
  a.box([wide, 0.03, high], [0, 0.012, 0], PAPER);
  for (const [i, radius] of [0.5, 0.38, 0.26].entries()) {
    a.lathe([[radius, 0], [radius - 0.035, 0]], [0, -0.006, 0.32], i === 1 ? NAVY : CORAL, 18, { isOpen: true, turn: [UP, 0, 0] });
  }
  for (const [x, z, color] of [[0.42, 0.6, 0xe0b23e], [-0.3, 0.56, 0x3f86a8], [0, 0.32, CORAL]] as const) a.lathe([[0.09, 0], [0, 0]], [x, -0.012, z], color, 12, { isOpen: true, turn: [UP, 0, 0] });
  print(a, "OPENING", 0.2, -0.42, NAVY, 0.036);
  print(a, "SOON", 0.26, -0.73, CORAL, 0.048);
  return a;
}

export const SHUTTER_PROPS: Readonly<Record<string, () => Carver>> = {
  ...Object.fromEntries(UNITS.map((unit, i) => [assetOf("shutter", unit), () => rollDown(3600 + i, frontOf(unit).wide, unit.name === "FOOD COURT" ? HIGH - 0.3 : HEAD, PAINT[unit.name]![0])])),
  ...Object.fromEntries(UNITS.filter(facesStreet).map((unit, i) => [assetOf("blind", unit), () => rollDown(3630 + i, unit.quad.x1 - unit.quad.x0, HIGH, PAINT[unit.name]![0])])),
  poster_soon: poster,
};

export function placeShutters(): Placement[] {
  return UNITS.flatMap((unit) => {
    const stance = standsAt(unit);
    const across = unit.name === "CLOTHES" ? frontOf(unit).wide / 12 : frontOf(unit).door;
    return [
      { ...stance, asset: assetOf("shutter", unit), scale: 1, isShadowless: true },
      { ...stance, ...toWorldSpot(stance, across, POSTER.out), y: stance.y + POSTER.up, asset: "poster_soon", scale: 1, isShadowless: true },
    ];
  });
}

export function placeBlinds(): Placement[] {
  return UNITS.filter(facesStreet).flatMap((unit) => {
    const [x, y] = [(unit.quad.x0 + unit.quad.x1) / 2, unit.level * MALL.storey];
    const blind = { asset: assetOf("blind", unit), x, y, z: STREET.z, rotY: 0, scale: 1, isShadowless: true };
    if (unit.level > 0) return [blind];
    return [blind, { ...blind, asset: "poster_soon", x: Math.sign(x) * STREET.window, y: STREET.up, z: STREET.z + POSTER.out }];
  });
}
