import type { PackedGeometry } from "../../world/kitFormat.ts";
import { MATTE_CODE, TO_UNIT } from "../../world/kitFormat.ts";
import { blend, GLOW_CODE, LACQUER_CODE, mix } from "../../world/sculptor.ts";
import { type Clay, heightOf, innerRadius, radiusAt } from "./clay.ts";
import { CLAY_TONES, EMBER, GLAZES } from "./glazes.ts";

const SIDES = 32;
const OUTSIDE = 34;
const LIP = 3;
const INSIDE = 14;
const ROWS = OUTSIDE + LIP + INSIDE + 2;
const FLOOR = 0.009;
const FOOT = 0.045;
const GROOVES = { every: 0.0115, deep: 0.0006 } as const;
const DEEP_SHADE = 0.62;
const DRIPS = 0.06;
const THIN_AT_LIP = 0.05;
const GLOWS_FROM = 0.35;

export interface Dip {
  readonly glaze: number;
  readonly from: number;
  readonly to: number;
}

export interface Pot {
  readonly clay: Clay;
  readonly dips: readonly Dip[];
  readonly state: keyof typeof CLAY_TONES;
  readonly heat: number;
  readonly seed: number;
}

interface Row {
  readonly radius: number;
  readonly y: number;
  readonly level: number;
  readonly depth: number;
}

function rowsOf(clay: Clay): Row[] {
  const height = heightOf(clay);
  const floor = mix(height, FLOOR, clay.raised);
  const outer = Array.from({ length: OUTSIDE + 1 }, (_, i): Row => {
    const level = i / OUTSIDE;
    const groove = Math.sin((level * height * Math.PI * 2) / GROOVES.every) * GROOVES.deep;
    return { radius: radiusAt(clay, level) + groove, y: level * height, level, depth: 0 };
  });
  const rim = radiusAt(clay, 1);
  const inner = innerRadius(rim, clay.raised);
  const lip = Array.from({ length: LIP }, (_, i): Row => {
    const turn = ((i + 1) / (LIP + 1)) * Math.PI;
    return { radius: mix(rim, inner, (1 - Math.cos(turn)) / 2), y: height + Math.sin(turn) * (rim - inner) * 0.42, level: 1, depth: 0 };
  });
  const within = Array.from({ length: INSIDE }, (_, i): Row => {
    const depth = i / (INSIDE - 1);
    const y = mix(height, floor, depth);
    const curl = Math.sqrt(1 - Math.max(0, depth - 0.8) ** 2 / 0.06);
    return { radius: innerRadius(radiusAt(clay, y / height), clay.raised) * curl, y, level: y / height, depth };
  });
  return [{ radius: 0, y: 0, level: 0, depth: 0 }, ...outer, ...lip, ...within, { radius: 0, y: floor, level: floor / height, depth: 1 }];
}

function dripAt(turn: number, seed: number): number {
  const wave = Math.sin(turn * 3 + seed) + 0.7 * Math.sin(turn * 7 + seed * 2.3) + 0.5 * Math.sin(turn * 13 - seed * 1.7);
  return DRIPS * Math.max(-0.4, wave * 0.6);
}

function toneAt({ dips, state, seed }: Pot, { level, y, depth }: Row, turn: number): { readonly color: number; readonly isShiny: boolean } {
  const drip = state === "fired" ? dripAt(turn, seed) : 0;
  const layer = y > 0.004 ? dips.findLast(({ from, to }) => level >= from - (from > 0 ? drip : 0) && level >= from * 0.5 && level <= to) : undefined;
  const band = 0.5 + 0.5 * Math.sin((y * Math.PI * 2) / GROOVES.every);
  const shade = 1 - depth * DEEP_SHADE;
  if (!layer) return { color: blend(0, blend(CLAY_TONES[state], 0x3a2018, band * 0.1), shade), isShiny: state === "wet" };
  const { raw, fired, thin } = GLAZES[layer.glaze]!;
  if (state !== "fired") return { color: blend(0, blend(raw, fired, 0.12), shade), isShiny: false };
  const wornAtLip = Math.max(0, 1 - (1 - level) / THIN_AT_LIP);
  const wornAtEdge = Math.max(0, 1 - Math.abs(level - layer.from + (layer.from > 0 ? drip : 0)) / FOOT);
  return { color: blend(0, blend(fired, thin, Math.max(wornAtLip * 0.85, wornAtEdge * 0.6, band * 0.16)), shade), isShiny: true };
}

const COLUMNS = SIDES + 1;

const index = Uint16Array.from({ length: ROWS * SIDES * 6 }, (_, i) => {
  const [quad, corner] = [Math.floor(i / 6), i % 6];
  const low = Math.floor(quad / SIDES) * COLUMNS + (quad % SIDES);
  return [low, low + COLUMNS, low + 1, low + 1, low + COLUMNS, low + COLUMNS + 1][corner]!;
});

export function turnPot(pot: Pot): PackedGeometry {
  const rows = rowsOf(pot.clay);
  const count = rows.length * COLUMNS;
  const [position, normal, tone] = [new Int16Array(count * 4), new Int8Array(count * 4), new Uint8Array(count * 4)];
  rows.forEach((row, r) => {
    const [below, above] = [rows[Math.max(0, r - 1)]!, rows[Math.min(rows.length - 1, r + 1)]!];
    const [rise, spread] = [above.y - below.y, above.radius - below.radius];
    const length = Math.hypot(rise, spread) || 1;
    for (let side = 0; side < COLUMNS; side += 1) {
      const turn = ((side % SIDES) / SIDES) * Math.PI * 2;
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      const at = (r * COLUMNS + side) * 4;
      position.set([cos * row.radius * TO_UNIT, row.y * TO_UNIT, -sin * row.radius * TO_UNIT], at);
      normal.set([(cos * rise * 127) / length, (-spread * 127) / length, (-sin * rise * 127) / length], at);
      const { color, isShiny } = toneAt(pot, row, turn);
      const seen = blend(color, EMBER, pot.heat);
      tone.set([seen >> 16, seen >> 8, seen, pot.heat > GLOWS_FROM ? GLOW_CODE : isShiny ? LACQUER_CODE : MATTE_CODE], at);
    }
  });
  return { position, normal, tone, index };
}
