import type { Block } from "../../elsewhere/elsewhere.ts";
import type { Piece } from "../../venues/venue.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Spot } from "./shadows.ts";
import { ISLES, TOWERS, WINCHES } from "./townPlan.ts";

const [TO_EAST, TO_WEST, INWARDS] = [Math.PI / 2, -Math.PI / 2, Math.PI];

interface Standing {
  readonly asset: string;
  readonly at: Spot;
  readonly turn?: number;
  readonly half: Spot;
  readonly high: number;
}

const HOUSE = { house_narrow: [1.8, 1.9], house_wide: [2.2, 1.9], house_low: [2, 1.9] } as const satisfies Readonly<Record<string, Spot>>;
const houseAt = (asset: keyof typeof HOUSE, at: Spot, turn: number): Standing => ({ asset, at, turn, half: HOUSE[asset], high: 8 });
const small = (asset: string, at: Spot, half: Spot, turn = 0): Standing => ({ asset, at, half, turn, high: 1 });

const LAMPS: readonly Spot[] = [[-2.4, 8.4], [2.6, 5.2], [-5.2, -11.2], [2.6, -18.2], [24.6, -13.4], [16.2, -19.4], [-1.2, -37.4], [7.2, -41.2]];

const STANDING: readonly Standing[] = [
  houseAt("house_wide", [4.9, 8.6], TO_WEST),
  houseAt("house_narrow", [-5, 9.4], TO_EAST),
  houseAt("house_low", [-3.7, -20], 0),
  houseAt("house_narrow", [0.2, -20.1], 0),
  houseAt("house_wide", [23.9, -20.4], TO_WEST),
  houseAt("house_low", [19.6, -22], 0),
  small("stall", [-4.7, -16.4], [1.2, 0.75], TO_EAST),
  small("bench", [2, 10.6], [0.9, 0.35], INWARDS),
  small("bell", [22.6, -15.4], [1.2, 1.2], 0.5),
  small("crate", [-4.9, -14.5], [0.45, 0.35], 0.3),
  small("crate", [2.7, -19.6], [0.45, 0.35], -0.2),
  small("crate", [0.1, -41.8], [0.45, 0.35], 0.25),
  small("crate", [6.4, -42.1], [0.45, 0.35], -0.35),
  small("mop", [2.6, 11.9], [0.2, 0.2], 0.6),
  ...Object.values(WINCHES).map(({ at }) => small("winch", at, [0.75, 0.8])),
  ...Object.entries(TOWERS).map(([asset, { at, round, high }]): Standing => ({ asset, at, half: [round * 0.86, round * 0.86], high })),
  ...LAMPS.map((at): Standing => ({ asset: "lamp", at, half: [0.15, 0.15], high: 3 })),
];

export const GATE_AT: Spot = [3, -42.6];
export const GATE_DOOR: Block = { from: [GATE_AT[0] - 1.45, 0, GATE_AT[1] - 0.4], to: [GATE_AT[0] + 1.45, 4.4, GATE_AT[1] + 0.2] };

const FAR: readonly { readonly at: Vec; readonly turn: number; readonly houses: readonly string[] }[] = [
  { at: [-34, -3, -30], turn: 0.4, houses: ["house_low", "house_narrow"] },
  { at: [-30, 4, 16], turn: 1.9, houses: ["house_wide", "house_narrow"] },
  { at: [44, -2, 6], turn: -1.2, houses: ["house_narrow", "house_low"] },
  { at: [46, 5, -40], turn: -0.5, houses: ["house_low", "house_wide"] },
  { at: [-18, 2, -62], turn: 0.2, houses: ["house_narrow", "house_low"] },
  { at: [24, -3, -66], turn: -0.3, houses: ["house_wide", "house_narrow"] },
];
const centre = (isle: keyof typeof ISLES): Vec => [(ISLES[isle].x0 + ISLES[isle].x1) / 2, 0, (ISLES[isle].z0 + ISLES[isle].z1) / 2];

export const PIECES: readonly Piece[] = [
  { asset: "isle_station", at: centre("station") },
  { asset: "isle_square", at: centre("market") },
  { asset: "isle_square", at: centre("church"), turn: Math.PI / 2 },
  { asset: "isle_gate", at: centre("gate") },
  { asset: "line", at: [0, 0, 13] },
  { asset: "gate", at: [GATE_AT[0], 0, GATE_AT[1]] },
  ...STANDING.map(({ asset, at, turn = 0 }): Piece => ({ asset, at: [at[0], 0, at[1]], turn })),
  ...FAR.flatMap(({ at, turn, houses }): Piece[] => [
    { asset: "isle_square", at, turn },
    ...houses.map((asset, i): Piece => ({ asset, at: [at[0] + Math.cos(turn) * (i * 4.6 - 2.3), at[1], at[2] - Math.sin(turn) * (i * 4.6 - 2.3)], turn: turn + (i - 0.5) * 0.3 })),
  ]),
];

const blockOf = ({ at: [across, out], half, turn = 0, high }: Standing): Block => {
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [wide, deep] = [half[0] * c + half[1] * s, half[0] * s + half[1] * c];
  return { from: [across - wide, 0, out - deep], to: [across + wide, high, out + deep] };
};
const [gateX, gateZ] = GATE_AT;
export const WALLS: readonly Block[] = [
  ...STANDING.map(blockOf),
  ...[-1, 1].map((side): Block => ({ from: [gateX + side * 1.98 - 0.55, 0, gateZ - 0.6], to: [gateX + side * 1.98 + 0.55, 4.4, gateZ + 0.6] })),
];

export const LIT_LAMPS: readonly Vec[] = LAMPS.map(([across, out]) => [across, 2.85, out]);
