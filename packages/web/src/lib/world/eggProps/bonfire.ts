import { Carver } from "../carver.ts";
import { blend, type Vec } from "../sculptor.ts";
import { any, LIT, TAU, UP } from "../shopJoinery.ts";

const [CHARRED, ASH, PALE] = [0x46413d, 0x5b5651, 0x756f68] as const;
const BONES = [0xd8ccb0, 0xc4b594, 0xb3a586, 0x8f826a] as const;
const EMBERS = [0xb5370f, 0xd9561a, 0x8f240a] as const;
const [BLADE, SCORCHED, HILT] = [0x7d7f85, 0x4a3a34, 0x55504e] as const;
const SPREAD = 0.62;
const RINGS = [[0, 0.2], [0.22, 0.185], [0.42, 0.13], [0.64, 0.075], [0.84, 0.03], [1, -0.012]] as const;

function heapAt(x: number, y: number): number {
  const reach = Math.min(1, Math.hypot(x, y) / SPREAD);
  const k = RINGS.findIndex(([at]) => at >= reach);
  if (k <= 0) return RINGS[0][1];
  const [from, to] = [RINGS[k - 1]!, RINGS[k]!];
  return from[1] + ((to[1] - from[1]) * (reach - from[0])) / (to[0] - from[0]);
}

function ash(a: Carver): void {
  const around = 18;
  const bumps = RINGS.map(() => Array.from({ length: around }, () => a.random()));
  const rows = RINGS.map(([at, up], ring) =>
    Array.from({ length: around + 1 }, (_, i): Vec => {
      const angle = (i / around) * TAU;
      const bump = bumps[ring]![i % around]!;
      const reach = at * SPREAD * (ring > 2 ? 0.88 + bump * 0.2 : 1);
      return [Math.cos(angle) * reach, Math.sin(angle) * reach, up + (ring > 0 && ring < 5 ? (bump - 0.5) * 0.03 : 0)];
    }),
  );
  a.sheet(rows, [0, 0, -1], (ring, i) => ({ color: ring + bumps[2]![i]! < 2.5 ? PALE : ring + bumps[4]![i]! < 4.2 ? ASH : CHARRED }), 75);
}

function bone(a: Carver, x: number, y: number, turn: number, length: number, thick: number, tilt: number, lift: number): void {
  a.at([x, y, heapAt(x, y) + thick * 0.7 + lift], [0, tilt, turn], () => {
    const color = any(a, BONES);
    a.lathe([[0.0001, 0], [thick * 1.9, 0.02], [thick * 0.9, 0.075], [thick * 0.9, length - 0.075], [thick * 1.8, length - 0.02], [0.0001, length]], [-length / 2, 0, 0], color, 5, { isOpen: true, turn: [0, UP, 0], smooth: 130 });
  });
}

function skull(a: Carver, x: number, y: number, turn: number, isBuried: boolean): void {
  a.at([x, y, heapAt(x, y) + (isBuried ? 0.005 : 0.06)], [0.2, 0.18, turn], () => {
    a.ball(0.078, [0, 0.02, 0.03], BONES[1], 2, { stretch: [0.84, 1.12, 0.9] });
    if (isBuried) return;
    a.box([0.1, 0.062, 0.056], [0, -0.042, 0.014], BONES[1], 0.01);
    a.box([0.06, 0.05, 0.05], [0, -0.047, -0.03], BONES[2], 0.012, { taper: 1.3 });
    for (const side of [-1, 1]) a.lathe([[0.0155, 0], [0.0001, 0.0005]], [side * 0.0235, -0.0745, 0.014], CHARRED, 7, { turn: [UP, 0, 0], isOpen: true, stretch: [1, 0.85, 1] });
    a.quad(0.012, 0.016, [0, -0.0745, -0.022], CHARRED);
    for (const tooth of [-0.5, 0.5]) a.quad(0.003, 0.014, [tooth * 0.015, -0.0735, -0.034], CHARRED);
  });
}

function sword(a: Carver): void {
  const [low, high, turns] = [0.02, 0.92, 3.2] as const;
  const steps = 27;
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const angle = t * turns * TAU;
    const [coil, wide, thin] = [0.03 * Math.min(1, (1 - t) * 6), 0.026 + 0.016 * t, 0.011 + 0.003 * t];
    const middle: Vec = [Math.cos(angle) * coil, Math.sin(angle) * coil, low + (high - low) * t];
    return [[wide, 0], [0, thin], [-wide, 0], [0, -thin], [wide, 0]].map(([u, v]): Vec => [middle[0] + Math.cos(angle) * u! - Math.sin(angle) * v!, middle[1] + Math.sin(angle) * u! + Math.cos(angle) * v!, middle[2]]);
  });
  for (let side = 0; side < 4; side += 1) {
    a.sheet(rows.map((row) => [row[side]!, row[side + 1]!]), [0, 0, (low + high) / 2], (row) => ({ color: blend(SCORCHED, BLADE, Math.floor((row / steps) * 4) / 3) }), 180);
  }
  a.tube([[-0.17, 0, 0.9], [-0.12, 0, 0.935], [0, 0, 0.94], [0.12, 0, 0.935], [0.17, 0, 0.9]], 0.022, HILT, 5);
  for (const side of [-1, 1]) a.ball(0.03, [side * 0.175, 0, 0.893], HILT, 1);
  a.lathe([[0.034, 0], [0.034, 0.03], [0.02, 0.045]], [0, 0, 0.93], HILT, 6, { isOpen: true });
  a.lathe(Array.from({ length: 8 }, (_, i) => [i % 2 ? 0.0235 : 0.0185, i * 0.025] as const), [0, 0, 0.965], 0x4a3526, 6, { smooth: 100, isOpen: true });
  a.lathe([[0.018, 0], [0.036, 0.022], [0.036, 0.042], [0.014, 0.066], [0.0001, 0.07]], [0, 0, 1.138], HILT, 7, { smooth: 100, isOpen: true });
}

export function darkSoulsBonfire(): Carver {
  const a = new Carver(885, 0.3);
  ash(a);
  a.at([0.01, 0, 0.12], [0.07, -0.09, 0.4], () => sword(a));
  for (const [x, y, turn, length, thick, tilt, lift] of [
    [-0.3, -0.22, 0.7, 0.36, 0.015, 0.1, 0],
    [0.27, -0.27, -0.5, 0.32, 0.014, -0.12, 0.006],
    [0.36, 0.14, 1.4, 0.34, 0.015, 0.05, 0.016],
    [-0.12, 0.35, 0.2, 0.3, 0.013, 0.04, 0.014],
    [0.05, -0.41, 0.15, 0.24, 0.011, 0.02, 0.012],
    [0.14, 0.2, 2.5, 0.26, 0.012, 0.3, 0],
  ] as const) bone(a, x, y, turn, length, thick, tilt, lift);
  skull(a, 0.2, -0.13, 0.35, false);
  skull(a, -0.24, 0.31, -2.4, true);
  for (let i = 0; i < 10; i += 1) {
    const [angle, reach] = [i * 2.4, 0.07 + a.random() * 0.26];
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    if (i % 3) a.lathe([[0.016 + a.random() * 0.012, 0], [0.0001, 0.015]], [x, y, heapAt(x, y) + 0.012], any(a, EMBERS), 6, { ...LIT, isOpen: true, smooth: 100 });
    else a.box([0.07, 0.04, 0.03], [x, y, heapAt(x, y) + 0.006], CHARRED, 0, { turn: [a.random() * 0.5, 0.2, angle] });
  }
  return a;
}
