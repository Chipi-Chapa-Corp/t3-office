import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { CHROME, CREAM, type Curve, DARK, follow, lacquer, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { carveFarWheels, LENS, roundLamp, SIDES, STOP, TURN } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bucketSeat, carveDial, carveHelm, column, pedals, type Trim } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, helm, dials, places, clockwork } = MODELS.racer;
const { key } = clockwork!;
const UP = Math.PI / 2;
const TRIM: Trim = { floor: 0.21, hide: 0xe8d5a6, seam: 0xb08a4e };
const NAVY = lacquer(0x23365c);
const BRASS: Skin = { color: 0xe2b34f, code: CHROME.code };
const CLOTH = 0xcdbf9e;
const HEM = 0x2f4468;

const HALF: Curve = [[-1.44, 0.03], [-1.38, 0.15], [-1.2, 0.29], [-0.9, 0.38], [-0.5, 0.43], [0.1, 0.43], [0.6, 0.38], [1.1, 0.32], [1.32, 0.24], [1.42, 0.12], [1.45, 0.02]];
const TOP: Curve = [[-1.44, 0.5], [-1.38, 0.59], [-1.2, 0.71], [-0.9, 0.82], [-0.66, 0.87], [0.16, 0.87], [0.6, 0.81], [1.1, 0.72], [1.32, 0.63], [1.42, 0.54], [1.45, 0.46]];
const BELLY: Curve = [[-1.44, 0.44], [-1.3, 0.28], [-1, 0.2], [1, 0.19], [1.3, 0.25], [1.45, 0.42]];
const ROUND = 16;
const HATCH = { front: 0.16, rear: -0.66, from: 4, to: 12 } as const;
const CHECKS = { front: -0.72, rear: -0.98 } as const;
const AHEADS = [1.45, 1.42, 1.32, 1.1, 0.85, 0.6, 0.38, HATCH.front, -0.1, -0.38, HATCH.rear, CHECKS.front, -0.785, -0.85, -0.915, CHECKS.rear, -1.2, -1.38, -1.44] as const;
const FAR_AHEADS = [1.45, 1.32, 0.6, HATCH.front, HATCH.rear, -1.2, -1.44] as const;
const WING = { inner: 0.455, outer: handling.halfWidth, gap: 0.055, from: 0.2, to: Math.PI - 0.12 } as const;

const COVER_TOP: Curve = [[-1.58, 0.05], [-1.52, 0.5], [-1.35, 0.82], [-0.95, 0.96], [-0.3, 1], [0.3, 0.98], [1.1, 0.9], [1.4, 0.72], [1.53, 0.4], [1.58, 0.05]];
const COVER = { half: 0.74, foot: 0.02, folds: 11, deep: 0.022 } as const;

function skinOf(ahead: number, row: number, column: number): Skin {
  if (ahead > 1.4) return CHROME;
  if (ahead < CHECKS.front + 0.01 && ahead > CHECKS.rear) return (row + column) % 2 === 0 ? CREAM : NAVY;
  if (column === 0 || column === ROUND - 1) return NAVY;
  return column === ROUND / 2 - 1 || column === ROUND / 2 ? CREAM : PAINTED;
}

function hoopAt(ahead: number, every: number): Vec[] {
  const [half, top, low] = [HALF, TOP, BELLY].map((curve) => follow(curve, ahead)) as [number, number, number];
  return Array.from({ length: ROUND / every + 1 }, (_, i) => {
    const angle = (Math.PI * i * every) / ROUND;
    const across = Math.cos(angle);
    return spot(ahead, Math.sign(across) * Math.abs(across) ** 0.75 * half, mix(low, top, Math.sin(angle) ** 0.6));
  });
}

function shell(a: Carver, isFar: boolean): void {
  const aheads: readonly number[] = isFar ? FAR_AHEADS : AHEADS;
  const every = isFar ? 2 : 1;
  const rows = aheads.map((ahead) => hoopAt(ahead, every));
  a.sheet(rows, spot(0, 0, 0.45), (row, column) => {
    const [ahead, at] = [aheads[row]!, column * every];
    const isOpen = ahead <= HATCH.front && ahead > HATCH.rear && at >= HATCH.from && at < HATCH.to;
    return isOpen ? null : skinOf(ahead, row, at);
  }, 50);
  a.sheet([rows.map((row) => row[0]!), rows.map((row) => row.at(-1)!)], spot(0, 0, 0.6), () => NAVY);
  if (isFar) return;
  const [first, last] = [AHEADS.indexOf(HATCH.front), AHEADS.indexOf(HATCH.rear)];
  const beside = rows.slice(first, last + 1);
  const across = (row: number) => rows[row]!.slice(HATCH.from + 1, HATCH.to);
  a.tube([...beside.map((row) => row[HATCH.from]!), ...across(last), ...beside.toReversed().map((row) => row[HATCH.to]!), ...across(first).toReversed()], 0.022, TRIM.hide, 6, { isClosed: true });
}

function wings(a: Carver, isFar: boolean): void {
  const [steps, across] = isFar ? [4, 2] : [12, 5];
  const radius = wheels.radius + WING.gap;
  a.mirrored(() => {
    for (const { at } of [wheels.front, wheels.rear]) {
      const arcs = Array.from({ length: steps + 1 }, (_, i) => {
        const angle = mix(WING.from, WING.to, i / steps);
        return Array.from({ length: across + 1 }, (_, k): Vec => {
          const share = k / across;
          const reach = radius + 0.045 * Math.sin(share * Math.PI) - (share === 1 ? 0.02 : 0);
          return spot(at + Math.cos(angle) * reach, mix(WING.inner, WING.outer, share), wheels.radius + Math.sin(angle) * reach);
        });
      });
      a.sheet(arcs, spot(at, 0.56, wheels.radius), (_, column) => (!isFar && column === across - 1 ? CREAM : NAVY), 60);
    }
    a.box([WING.outer - 0.36, 0.98, 0.035], spot(0.03, (WING.outer + 0.36) / 2, 0.215), NAVY.color, isFar ? 0 : 0.012, { code: NAVY.code });
    if (isFar) return;
    for (const k of [-1, 0, 1]) a.box([0.02, 0.86, 0.008], spot(0.03, 0.57 + k * 0.05, 0.236), CREAM.color, 0.002);
  });
}

function lamps(a: Carver, isFar: boolean): void {
  a.mirrored(() => {
    roundLamp(a, isFar, "nose", spot(1.24, 0.31, 0.8), 0.105, LENS, BRASS, 0.12);
    roundLamp(a, isFar, "nose", spot(1.32, 0.56, 0.62), 0.032, TURN, BRASS, 0.05);
    roundLamp(a, isFar, "tail", spot(-1.3, 0.56, 0.52), 0.032, TURN, BRASS, 0.05);
    if (!isFar) a.tube([spot(1.15, 0.31, 0.75), spot(1.12, 0.26, 0.6)], 0.016, BRASS.color, 6, { code: BRASS.code });
  });
  roundLamp(a, isFar, "tail", spot(-1.42, 0, 0.56), 0.045, STOP, BRASS, 0.05);
}

function printed(a: Carver): void {
  for (const s of SIDES) {
    a.cylinder(0.15, 0.012, spot(0.62, s * 0.372, 0.5), CREAM.color, 0.003, 28, { turn: [0, s * UP, 0], code: CREAM.code });
    a.ring(0.15, 0.007, spot(0.62, s * 0.38, 0.5), NAVY.color, 28, 4, [0, UP, 0]);
    a.write("7", 0.19, spot(0.62, s * 0.386, 0.5), NAVY.color, [0, 0, s * UP], 0.017);
    for (const ahead of [-1.05, -0.75, -0.3, 0.25, 0.95]) a.box([0.012, 0.05, 0.03], spot(ahead, s * (follow(HALF, ahead) + 0.004), follow(BELLY, ahead) + 0.012), CHROME.color, 0.003, { code: CHROME.code });
    for (const k of [0, 1, 2, 3]) a.box([0.012, 0.026, 0.13], spot(0.94 - k * 0.05, s * (follow(HALF, 0.94 - k * 0.05) * 0.97), 0.5), DARK.color, 0.004);
  }
  for (const k of [-2, -1, 0, 1, 2]) a.box([0.012, 0.03, 0.2 - Math.abs(k) * 0.03], spot(1.44, k * 0.042, 0.47), BRASS.color, 0.004, { code: BRASS.code });
  a.ball(0.028, spot(1.3, 0, 0.665), BRASS.color, 2, { code: BRASS.code, stretch: [0.7, 1.6, 1] });
  a.at(spot(key.ahead, 0, key.up), [-key.lean, 0, 0], () => {
    a.cylinder(0.085, 0.05, [0, 0, -0.02], BRASS.color, 0.012, 20, { code: BRASS.code });
    a.cylinder(0.05, 0.006, [0, 0, 0.028], DARK.color, 0, 14);
  });
}

function cockpit(a: Carver): void {
  a.box([0.74, HATCH.front - HATCH.rear + 0.6, 0.02], spot(0.02, 0, TRIM.floor), 0x6f5a3c);
  a.box([0.72, 0.03, 0.17], spot(0.15, 0, 0.77), PAINTED.color, 0.012, { paint: true, turn: [-0.3, 0, 0] });
  a.box([0.6, 0.03, 0.6], spot(HATCH.rear + 0.01, 0, 0.5), TRIM.hide, 0.01);
  bucketSeat(a, places[0]!, TRIM);
  carveDial(a, dials[0], 8);
  carveDial(a, dials[1], clockwork!.turns);
  pedals(a, helm, 0.44, TRIM.floor);
  column(a, helm, [0.42, 0.58]);
}

export function drawKey(a: Carver): void {
  const finish = { code: BRASS.code } as const;
  a.cylinder(0.034, 0.3, [0, 0, -0.06], BRASS.color, 0.008, 14, finish);
  a.cylinder(0.056, 0.035, [0, 0, 0.05], BRASS.color, 0.01, 18, finish);
  a.ball(0.06, [0, 0, 0.28], BRASS.color, 2, { ...finish, stretch: [1.1, 0.6, 1] });
  for (const s of SIDES) a.ring(0.125, 0.032, [s * 0.155, 0, 0.32], BRASS.color, 28, 8, [UP, 0, 0]);
}

export function carveKey(): Carver {
  const a = new Carver(83, 0.15);
  drawKey(a);
  return a;
}

export function carveCover(): Carver {
  const a = new Carver(84, 0.25);
  const [rows, columns] = [30, 18];
  const sheet = Array.from({ length: rows + 1 }, (_, row) => {
    const share = row / rows;
    const ahead = mix(COVER_TOP.at(-1)![0], COVER_TOP[0]![0], share);
    const top = follow(COVER_TOP, ahead);
    return Array.from({ length: columns + 1 }, (_, column): Vec => {
      const angle = (Math.PI * column) / columns;
      const [across, rise] = [Math.cos(angle), Math.sin(angle) ** 0.55];
      const fold = COVER.deep * (1 - rise) * Math.sin(share * Math.PI * 2 * COVER.folds);
      const half = COVER.half * (1 - 0.18 * Math.abs(2 * share - 1) ** 6);
      return spot(ahead, Math.sign(across) * (Math.abs(across) ** 0.6 * half * mix(1, 0.93, rise) + fold), mix(COVER.foot, top, rise));
    });
  });
  a.sheet(sheet, spot(0, 0, 0.4), (_, column) => ({ color: column === 0 || column === columns - 1 ? HEM : CLOTH }), 65);
  a.at(spot(key.ahead, 0, follow(COVER_TOP, key.ahead) + 0.004), [-0.12, 0, 0], () => {
    a.cylinder(0.075, 0.012, [0, 0, 0], DARK.color, 0, 20);
    a.ring(0.082, 0.014, [0, 0, 0.012], BRASS.color, 24, 6);
  });
  return a;
}

export function carveRacer(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(81, isFar ? 0 : 0.3), new Carver(82, 0)];
  shell(body, isFar);
  wings(body, isFar);
  lamps(body, isFar);
  const pane = [0, 0.5, 1].map((t) => [-1, -0.5, 0, 0.5, 1].map((share): Vec => spot(0.24 - t * 0.07 - 0.07 * share * share, share * (0.22 - t * 0.04), 0.85 + t * 0.15 - 0.03 * share * share)));
  glass.sheet(pane, spot(0, 0, 0.9), () => ({ color: 0xffffff, code: CHROME.code }), 60);
  if (isFar) {
    body.box([0.46, 0.15, 0.6], spot(places[0]!.ahead - 0.235, 0, 0.6), TRIM.hide);
    carveFarWheels(body, wheels, wheels.width);
  } else {
    printed(body);
    cockpit(body);
  }
  return { body, glass, doors: [], helm: carveHelm(helm.radius) };
}
