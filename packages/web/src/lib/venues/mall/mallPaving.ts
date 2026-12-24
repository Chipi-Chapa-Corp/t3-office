import type { Carver } from "../../world/carver.ts";
import type { Quad } from "../../world/plan.ts";
import { UP } from "../../world/shopJoinery.ts";
import type { Vec } from "../../world/sculptor.ts";
import { RUN } from "./ballRun.ts";
import { BACK_PASSAGE, floorsAt, HALL, INSIDE, type Level, SIDE_PASSAGE, STAIRWELL } from "./mallPlan.ts";

const TILE = 1.25;
const FIELD = [0x6f867d, 0x7a9188] as const;
const WAY = [0xc6b8a3, 0xbdae97] as const;
const BRASS = 0xc9a053;
const RAIL = 0xc24a30;
const SLEEPER = 0x2f4a5c;
const RINGS = [[3.0, 3.2, 0x2f4a5c], [3.2, 4.7, 0x5f8079], [4.7, 4.86, BRASS], [4.86, 5.5, 0x2f4a5c], [7.3, 7.45, BRASS], [7.45, 7.9, 0xa85f43]] as const;
const FRONT_WAY: Quad = { x0: -TILE, x1: TILE, z0: RUN.z + 5.5, z1: 0 };
const SIDE_WAY: Quad = { x0: INSIDE.x0, x1: -5.5, z0: -16.25, z1: -13.75 };
const GAUGE = 0.42;

const isWithin = ({ x0, x1, z0, z1 }: Quad, x: number, z: number) => x > x0 && x < x1 && z > z0 && z < z1;

function tile(a: Carver, level: Level, { x0, x1, z0, z1 }: Quad, y: number): void {
  for (let x = Math.floor(x0 / TILE) * TILE; x < x1; x += TILE) {
    for (let z = Math.floor(z0 / TILE) * TILE; z < z1; z += TILE) {
      const [l, r, n, f] = [Math.max(x, x0), Math.min(x + TILE, x1), Math.max(z, z0), Math.min(z + TILE, z1)];
      if (r - l < 0.01 || f - n < 0.01) continue;
      const isWay = level === 0 && [FRONT_WAY, SIDE_WAY].some((way) => isWithin(way, (l + r) / 2, (n + f) / 2));
      const isOdd = Math.abs(Math.round(x / TILE) + Math.round(z / TILE)) % 2;
      a.quad(r - l, f - n, [(l + r) / 2, -(n + f) / 2, y], (isWay ? WAY : FIELD)[isOdd]!, { turn: [-UP, 0, 0] });
    }
  }
}

function layRails(a: Carver, from: readonly [number, number], to: readonly [number, number], sway: number, count: number): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [ax, az] = [(to[0] - from[0]) / long, (to[1] - from[1]) / long];
  const spot = (share: number, side: number, y: number): Vec => {
    const off = Math.sin(share * Math.PI * 2) * sway + side;
    return [from[0] + ax * long * share - az * off, -(from[1] + az * long * share + ax * off), y];
  };
  for (const side of [-1, 1]) {
    const edges = [side * GAUGE - 0.045, side * GAUGE + 0.045];
    a.sheet(edges.map((edge) => Array.from({ length: 21 }, (_, i) => spot(i / 20, edge, 0.012))), [spot(0.5, 0, 0)[0], spot(0.5, 0, 0)[1], -9], () => ({ color: RAIL }));
  }
  for (let i = 0; i < count; i += 1) {
    const share = (i + 0.5) / count;
    const [[x, y], [nx, ny]] = [spot(share, 0, 0), spot(share + 0.01, 0, 0)];
    a.quad(0.12, GAUGE * 2 + 0.3, [x, y, 0.009], SLEEPER, { turn: [-UP, 0, Math.atan2(ny - y, nx - x)] });
  }
}

function inlay(a: Carver): void {
  for (const [low, high, color] of RINGS) a.lathe([[high, 0], [low, 0]], [RUN.x, -RUN.z, 0.005], color, 56, { isOpen: true });
  for (let i = 0; i < 16; i += 1) {
    const turn = ((i + 0.5) / 16) * Math.PI * 2;
    a.at([RUN.x, -RUN.z, 0.008], [0, 0, turn], () => a.quad(0.09, 1.52, [0, 3.95, 0], BRASS, { turn: [-UP, 0, 0] }));
  }
  a.quad(5.4, 1.5, [0, 1.5, 0.006], 0x4b5560, { turn: [-UP, 0, 0] });
  layRails(a, [0, -2.4], [0, FRONT_WAY.z0], 0.5, 14);
  layRails(a, [INSIDE.x0 + 0.3, -15], [SIDE_WAY.x1, -14.6], 0.3, 24);
}

export function pave(a: Carver, level: Level, y: number): void {
  for (const { x0, x1, z0, z1 } of floorsAt(level)) tile(a, level, { x0: Math.max(x0, HALL.x0), x1: Math.min(x1, HALL.x1), z0: Math.max(z0, HALL.z0), z1: Math.min(z1, HALL.z1) }, y);
  for (const { x0, x1, z0, z1 } of [BACK_PASSAGE, STAIRWELL, { ...HALL, z0: INSIDE.z0, z1: HALL.z0 }]) a.quad(x1 - x0, z1 - z0, [(x0 + x1) / 2, -(z0 + z1) / 2, y - 0.004], FIELD[0], { turn: [-UP, 0, 0] });
  if (level > 0) return;
  tile(a, level, SIDE_PASSAGE, y);
  inlay(a);
}
