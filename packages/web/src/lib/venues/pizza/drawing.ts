import { blend, type Vec } from "../../world/sculptor.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import type { Piece, Room } from "../venue.ts";
import type { FeastLook } from "./feast.ts";
import { FLIGHT, FULL, heatOf, type Pie, SLICES, TOPPING_NAMES, towards } from "./pie.ts";
import { bakingAt, BOARDS, type Ground, ovenAt, PLACES } from "./places.ts";
import { MARBLE, OVEN } from "./sizes.ts";

export const LAYERS = ["crust", ...TOPPING_NAMES] as const;
export type Layer = (typeof LAYERS)[number];
const SLICE_OF: Readonly<Record<Layer, string>> = { crust: "crust_slice", sauce: "sauce_slice", cheese: "cheese_slice", salami: "salami_slice", mushrooms: "mushroom_slice", olives: "olive_slice", basil: "basil_slice" };
export const FEAST_LAYERS = ["crust", "sauce", "cheese", "basil"] as const satisfies readonly Layer[];
export const TIMES = { slides: 0.95, turns: 0.55, drops: 0.4, eats: 0.7, cheers: 2.2 } as const;
const THROW = { high: 0.62, spin: 9 } as const;
const IN_HAND = { ahead: 0.34, up: 1.32, top: 1.74 } as const;
const OVERHEAD = { ahead: 0.1, up: 1.98, top: 1.98 } as const;
const HUGE_SCALE = 5.7;
const DOUGH = [[0, 0xfaf0d8], [0.45, 0xf3d9a4], [0.85, 0xdd9f52], [1.25, 0xb8692d], [1.7, 0x5a3322], [2.4, 0x211a19]] as const;
export const DOUGH_COLOR = DOUGH[0][1];
const CHEESE = [[0, 0xfffaf0], [0.4, 0xfff0c8], [0.9, 0xffd984], [1.3, 0xe9a548], [1.8, 0x7a4526], [2.4, 0x2a1f1c]] as const;

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
const tintAt = (stops: readonly (readonly [number, number])[], heat: number): number => {
  const next = stops.findIndex(([from]) => from > heat);
  if (next < 1) return stops.at(next === 0 ? 0 : -1)![1];
  const [[from, cold], [to, hot]] = [stops[next - 1]!, stops[next]!];
  return blend(cold, hot, (heat - from) / (to - from));
};
export const sizeOf = (size: number): number => 0.42 + 0.145 * size + 0.6 * Math.max(0, size - FULL);
const moved = ([x, y, z]: Vec, [toX, toY, toZ]: Vec, share: number, arc = 0): Vec => [x + (toX - x) * share, y + (toY - y) * share + arc * Math.sin(Math.PI * share), z + (toZ - z) * share];

export function layerAt(layer: Layer, pie: Pie, slice: number, { at, turn }: Ground, size: number, up = 0): Piece {
  const heat = heatOf(pie, slice);
  const wide = DISH_SCALE * size;
  const melted = layer === "cheese" ? 1.25 - 0.6 * ease(heat / 0.8) : layer === "crust" ? 0.55 + 0.6 * ease(heat / 0.7) : 1;
  const tint = layer === "crust" ? tintAt(DOUGH, heat) : layer === "cheese" ? tintAt(CHEESE, heat) : undefined;
  return { asset: SLICE_OF[layer], at: [at[0], at[1] + up, at[2]], turn: turn + towards(slice), scale: [wide, DISH_SCALE * melted, wide], ...(tint === undefined ? {} : { tint }) };
}

export interface Scene {
  readonly room: Room;
  readonly place: number;
  readonly now: Pie;
  readonly seconds: number;
  readonly eater: Vec | null;
}

export function groundOf({ room, place, now, seconds }: Scene): Ground {
  const [board, baking] = [BOARDS[place]!, bakingAt(room, place)];
  const share = ease(seconds / TIMES.slides);
  const half = now.side > 0 ? 0 : Math.PI;
  if (now.phase === "oven") {
    const isArriving = now.baked < TIMES.slides && now.side > 0;
    return isArriving ? { at: moved(board.at, baking.at, share, 0.22), turn: board.turn * (1 - share) } : { at: baking.at, turn: half - Math.PI * (1 - ease(seconds / TIMES.turns)) };
  }
  if (now.phase === "board" && now.eaten === 0 && share < 1) return { at: moved(baking.at, board.at, share, 0.22), turn: half + (board.turn - half) * share };
  return board;
}

export function drawSlices(scene: Scene): (Piece | null)[] {
  const { now, seconds, eater, place } = scene;
  const ground = groundOf(scene);
  const size = sizeOf(now.size);
  const isFlat = now.phase !== "air" && now.size > 0 && now.size <= FULL;
  return Array.from({ length: SLICES }, (_, slice) => slice).flatMap((slice) =>
    LAYERS.map((layer): Piece | null => {
      if (!isFlat || (layer !== "crust" && !now.toppings.includes(layer))) return null;
      const isNew = layer !== "crust" && now.phase === "dough" && now.toppings.at(-1) === layer;
      if (slice >= now.eaten) return layerAt(layer, now, slice, ground, size, isNew ? 0.24 * (1 - ease(seconds / TIMES.drops)) : 0);
      if (slice !== now.eaten - 1 || !eater || seconds > TIMES.eats) return null;
      const share = seconds / TIMES.eats;
      return layerAt(layer, now, slice, { at: moved(BOARDS[place]!.at, eater, ease(share * 1.7), 0.12), turn: ground.turn }, size * (share < 0.6 ? 1 : 1 - (share - 0.6) * 2));
    }),
  );
}

export const heldAt = (size: number): typeof IN_HAND | typeof OVERHEAD => (size > FULL ? OVERHEAD : IN_HAND);

export function discAt(place: number, size: number, seconds: number): Piece {
  const { at: [x, y, z], turn } = PLACES[place]!;
  const share = Math.min(1, seconds / FLIGHT);
  const [from, to] = [heldAt(size), heldAt(size + 1)];
  const ahead = from.ahead + (to.ahead - from.ahead) * share;
  const wide = DISH_SCALE * (sizeOf(size) + (sizeOf(size + 1) - sizeOf(size)) * share);
  return {
    asset: "thrown_dough",
    at: [x - Math.sin(turn) * ahead, y + from.up + (to.up - from.up) * share + THROW.high * 4 * share * (1 - share), z - Math.cos(turn) * ahead],
    turn: turn + seconds * THROW.spin,
    pitch: 0.16 * Math.sin(seconds * 5),
    roll: 0.12 * Math.cos(seconds * 6),
    scale: [wide, DISH_SCALE * (0.75 + 0.5 * share), wide],
    tint: DOUGH_COLOR,
  };
}

export const ballAt = (place: number): Piece => ({ asset: "dough_ball", at: BOARDS[place]!.at, turn: place, scale: [DISH_SCALE, DISH_SCALE, DISH_SCALE], tint: DOUGH_COLOR });

export function flameAt(room: Room, i: number, clock: number, roar: number): Piece {
  const [across, , out] = ovenAt(room);
  const tall = 1.05 + 0.3 * Math.sin(clock * (7 + i * 1.3) + i * 2) + 0.15 * Math.sin(clock * 17 + i);
  const [home, tongue]: readonly Vec[] = [
    [across - 0.5 + 0.09 * Math.sin(i * 2.6), OVEN.floor + 0.04, out + 0.3 - i * 0.08],
    [across + 0.42 * Math.sin(i * 2.4 + clock * 3), OVEN.floor + 0.12 + 0.05 * Math.sin(clock * 9 + i), out + 0.45 + (i % 3) * 0.12],
  ];
  const wide = 1.35 + 2.4 * roar;
  return { asset: "flame", at: moved(home!, tongue!, roar), turn: (i + clock) * (1 - roar) + 0.3 * Math.sin(clock * 4 + i) * roar, pitch: 1.3 * roar, scale: [wide, tall * (1 + 2.6 * roar), wide] };
}

export function feastSlices(look: FeastLook, eaten: number, sinceBite: number, eater: Vec | null): (Piece | null)[] {
  const middle: Vec = [MARBLE.across, MARBLE.top + (1 - look.landed) * 1.2, -MARBLE.deep];
  const shares = { crust: 1, sauce: look.sauce, cheese: look.cheese, basil: look.basil } as const;
  return Array.from({ length: SLICES }, (_, slice) => slice).flatMap((slice) =>
    FEAST_LAYERS.map((layer): Piece | null => {
      const [share, bite] = [shares[layer], sinceBite / TIMES.eats];
      const isFlying = slice === eaten - 1 && eater !== null && bite < 1;
      if (!look.isThere || share === 0 || (slice < eaten && !isFlying)) return null;
      const nearFire = 0.5 + 0.5 * Math.cos(towards(slice));
      const tint = layer === "crust" ? tintAt(DOUGH, look.heat * (0.85 + 0.25 * nearFire)) : layer === "cheese" ? tintAt(CHEESE, look.heat * 0.95) : undefined;
      const wide = DISH_SCALE * HUGE_SCALE * (layer === "sauce" ? share : 1) * (isFlying ? 1 - ease(bite) * 0.95 : 1);
      const drop = layer === "cheese" || layer === "basil" ? (1 - share) * 1.1 : 0;
      const at = isFlying ? moved(middle, eater, ease(bite), 0.35) : middle;
      return { asset: SLICE_OF[layer], at: [at[0], at[1] + drop, at[2]], turn: towards(slice) + (1 - look.landed) * 7, scale: [wide, DISH_SCALE * 2.6 * (layer === "crust" ? 0.6 + 0.6 * look.heat : 1), wide], ...(tint === undefined ? {} : { tint }) };
    }),
  );
}

export const peelUnder = ([x, y, z]: Vec, turn: number): Piece => ({ asset: "peel", at: [x, y - 0.008, z], turn });
