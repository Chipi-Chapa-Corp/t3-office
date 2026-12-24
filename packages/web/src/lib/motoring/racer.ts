import { Carver } from "../world/carver.ts";
import type { Skin } from "../world/mesh.ts";
import { mix, type Vec } from "../world/sculptor.ts";
import { CHROME, CREAM, type Curve, DARK, type End, follow, lacquer, PAINTED, spot } from "../world/vehicles/bodyPlan.ts";
import { between } from "../world/vehicles/coachwork.ts";
import { carveFarWheels, LENS, roundLamp, SIDES, STOP, TURN } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { bucketSeat, carveDial, carveHelm, column, pedals, type Trim } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, handling, helm, dials, places, clockwork } = MODELS.racer;
const { key } = clockwork!;
const UP = Math.PI / 2;
const FACE_UP: Vec = [-UP, 0, 0];
const TRIM: Trim = { floor: 0.21, hide: 0xe8d5a6, seam: 0xb08a4e };
const NAVY = lacquer(0x23365c);
const BRASS: Skin = { color: 0xe2b34f, code: CHROME.code };
const WORN = 0xf6d98a;
const ENGRAVED = 0x6b4a1c;
const HEADLAMP = {
  at: spot(1.24, 0.31, 0.8),
  sides: 28,
  shell: [[0, -0.158], [0.045, -0.15], [0.084, -0.114], [0.107, -0.054], [0.112, 0.012]],
  reflector: [[0.109, 0.014], [0.09, -0.034], [0.05, -0.067], [0.014, -0.077]],
  lens: [[0.107, 0.018], [0.094, 0.0252], [0.066, 0.0375], [0.033, 0.0465], [0, 0.0495]],
  flutes: [-0.075, -0.05, -0.025, 0, 0.025, 0.05, 0.075],
} as const;
const STRAP = { ahead: 0.42, wide: 0.055, hide: 0x7a4a2b } as const;
const MANIFOLDS = [1.02, 0.88, 0.74, 0.6] as const;
const PIPE = { side: 0.5, up: 0.345, end: -0.52 } as const;
const ROUNDEL = { ahead: 0.02, radius: 0.115, angle: 0.34, lean: 0.12 } as const;
const ROPE = 0xe9dcc0;
const SEAM = 0xa8976f;
const CLOTH = 0xcdbf9e;
const HEM = 0x2f4468;

const HALF: Curve = [[-1.44, 0.03], [-1.38, 0.15], [-1.2, 0.29], [-0.9, 0.38], [-0.5, 0.43], [0.1, 0.43], [0.6, 0.38], [1.1, 0.32], [1.32, 0.24], [1.42, 0.12], [1.45, 0.02]];
const TOP: Curve = [[-1.44, 0.5], [-1.38, 0.59], [-1.2, 0.71], [-0.9, 0.82], [-0.66, 0.87], [0.16, 0.87], [0.6, 0.81], [1.1, 0.72], [1.32, 0.63], [1.42, 0.54], [1.45, 0.46]];
const BELLY: Curve = [[-1.44, 0.44], [-1.3, 0.28], [-1, 0.2], [1, 0.19], [1.3, 0.25], [1.45, 0.42]];
const ROUND = 24;
const HATCH = { front: 0.16, rear: -0.66, from: 6, to: 18 } as const;
const CHECKS = { front: -0.72, rear: -0.98 } as const;
const AHEADS = [1.45, 1.42, 1.38, 1.32, 1.22, 1.1, 0.97, 0.85, 0.72, 0.6, 0.38, HATCH.front, 0, -0.18, -0.38, -0.52, HATCH.rear, CHECKS.front, -0.785, -0.85, -0.915, CHECKS.rear, -1.1, -1.2, -1.3, -1.38, -1.44] as const;
const FAR_AHEADS = [1.45, 1.32, 0.6, HATCH.front, HATCH.rear, -1.2, -1.44] as const;
const WING = { inner: 0.455, outer: handling.halfWidth, gap: 0.055, from: 0.2, to: Math.PI - 0.12 } as const;

const COVER_TOP: Curve = [[-1.58, 0.05], [-1.52, 0.5], [-1.35, 0.82], [-0.95, 0.96], [-0.3, 1], [0.3, 0.98], [1.1, 0.9], [1.4, 0.72], [1.53, 0.4], [1.58, 0.05]];
const COVER = { half: 0.74, foot: 0.02, folds: 11, deep: 0.022 } as const;

function skinOf(ahead: number, row: number, column: number): Skin {
  if (ahead > 1.4) return CHROME;
  if (ahead < CHECKS.front + 0.01 && ahead > CHECKS.rear) return (row + column) % 2 === 0 ? CREAM : NAVY;
  if (column === 0 || column === ROUND - 1) return NAVY;
  return Math.abs(column + 0.5 - ROUND / 2) < 2 ? CREAM : PAINTED;
}

function hullAt(ahead: number, angle: number, proud = 0): Vec {
  const [half, top, low] = [HALF, TOP, BELLY].map((curve) => follow(curve, ahead)) as [number, number, number];
  const across = Math.cos(angle);
  return spot(ahead, Math.sign(across) * Math.abs(across) ** 0.75 * (half + proud), mix(low, top + proud, Math.sin(angle) ** 0.6));
}

function hoopAt(ahead: number, every: number, proud = 0): Vec[] {
  return Array.from({ length: ROUND / every + 1 }, (_, i) => hullAt(ahead, (Math.PI * i * every) / ROUND, proud));
}

function shell(a: Carver, isFar: boolean): void {
  const aheads: readonly number[] = isFar ? FAR_AHEADS : AHEADS;
  const every = isFar ? 3 : 1;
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

function headlamp(a: Carver, glass: Carver): void {
  const { at, sides, shell: bowl, reflector, lens, flutes } = HEADLAMP;
  const finish = { code: BRASS.code, smooth: 70 } as const;
  const around = (radius: number, out: number, count: number) => Array.from({ length: count }, (_, i): Vec => [Math.cos((i / sides) * Math.PI * 2) * radius, Math.sin((i / sides) * Math.PI * 2) * radius, out]);
  a.mirrored(() => {
    a.at(at, [UP, 0, 0], () => {
      a.lathe(bowl, [0, 0, 0], BRASS.color, sides, { ...finish, isOpen: true });
      a.tube(around(0.115, 0.014, sides), 0.0098, BRASS.color, 5, { ...finish, isClosed: true });
      a.sheet(reflector.map(([radius, out]) => around(radius, out, sides + 1)), [0, 0, -1], (row) => (row === 0 ? CHROME : LENS), 70);
      a.ball(0.019, [0, 0, -0.045], LENS.color, 1, { code: LENS.code });
      a.box([0.022, 0.02, 0.03], [0, 0.122, 0.004], BRASS.color, 0.005, { code: BRASS.code });
    });
    a.tube([spot(1.17, 0.31, 0.71), spot(1.155, 0.3, 0.665), spot(1.12, 0.26, 0.6)], 0.015, BRASS.color, 8, { code: BRASS.code });
    a.lathe([[0.03, -0.012], [0.03, 0], [0.021, 0.008], [0.017, 0.022]], spot(1.171, 0.31, 0.683), BRASS.color, 12, finish);
  });
  glass.mirrored(() => glass.at(at, [UP, 0, 0], () => {
    glass.lathe(lens, [0, 0, 0], 0xffffff, sides, { code: CHROME.code, smooth: 70, isOpen: true });
    for (const x of flutes) {
      const tall = Math.sqrt(0.1 ** 2 - x ** 2);
      glass.tube([-1, -0.5, 0, 0.5, 1].map((share): Vec => [x, share * tall, 0.0495 - 2.75 * (x ** 2 + (share * tall) ** 2)]), 0.0012, 0xffffff, 3);
    }
  }));
}

function marker(a: Carver, end: End, at: Vec, radius: number, { color, code }: Skin): void {
  a.at(at, [end === "nose" ? UP : -UP, 0, 0], () => {
    a.lathe([[0, -1.45], [0.88, -0.95], [1.15, 0.1], [0.98, 0.2]].map(([wide, out]) => [wide! * radius, out! * radius] as const), [0, 0, 0], BRASS.color, 14, { code: BRASS.code, smooth: 60 });
    a.lathe([[0.99, 0.18], [0.7, 0.5], [0, 0.65]].map(([wide, out]) => [wide! * radius, out! * radius] as const), [0, 0, 0], color, 14, { code, smooth: 70 });
  });
}

function lamps(a: Carver, glass: Carver, isFar: boolean): void {
  if (isFar) {
    a.mirrored(() => {
      roundLamp(a, isFar, "nose", HEADLAMP.at, 0.105, LENS);
      roundLamp(a, isFar, "nose", spot(1.32, 0.56, 0.62), 0.032, TURN);
      roundLamp(a, isFar, "tail", spot(-1.3, 0.56, 0.52), 0.032, TURN);
    });
    roundLamp(a, isFar, "tail", spot(-1.42, 0, 0.56), 0.045, STOP);
    return;
  }
  headlamp(a, glass);
  a.mirrored(() => {
    marker(a, "nose", spot(1.32, 0.56, 0.62), 0.032, TURN);
    marker(a, "tail", spot(-1.3, 0.56, 0.52), 0.032, TURN);
  });
  marker(a, "tail", spot(-1.42, 0, 0.56), 0.045, STOP);
}

function joinHalves(a: Carver): void {
  const seam = (from: number, to: number) => {
    const steps = 9;
    a.tube(Array.from({ length: steps + 1 }, (_, i) => hullAt(mix(from, to, i / steps), UP, 0.003)), 0.0075, PAINTED.color, 5, { paint: true });
  };
  seam(1.38, HATCH.front + 0.04);
  seam(HATCH.rear - 0.05, key.ahead + 0.12);
  seam(key.ahead - 0.13, -1.4);
  for (const [i, ahead] of [1.2, 0.92, 0.5, 0.3, -0.76, -1.26].entries()) {
    const [x, y, z] = hullAt(ahead, UP, 0.007);
    const s = i % 2 ? 1 : -1;
    a.box([0.05, 0.028, 0.006], [x + s * 0.026, y, z], CHROME.color, 0.002, { code: CHROME.code, turn: [0, s * 0.12, 0] });
    a.quad(0.012, 0.04, [x, y, z - 0.0012], DARK.color, { turn: FACE_UP });
  }
}

function strapBonnet(a: Carver): void {
  a.sheet([STRAP.ahead, STRAP.ahead - STRAP.wide].map((ahead) => hoopAt(ahead, 1, 0.009)), spot(STRAP.ahead, 0, 0.4), () => ({ color: STRAP.hide }), 60);
  for (const s of SIDES) {
    const [x, y, z] = hullAt(STRAP.ahead - STRAP.wide / 2, s > 0 ? 0.42 : Math.PI - 0.42, 0.016);
    a.at([x, y, z], [0, s * 0.35, 0], () => {
      for (const up of [-0.03, 0.03]) a.box([0.01, 0.07, 0.01], [0, 0, up], BRASS.color, 0.003, { code: BRASS.code });
      for (const along of [-0.032, 0.032]) a.box([0.01, 0.01, 0.07], [0, along, 0], BRASS.color, 0.003, { code: BRASS.code });
      a.box([0.008, 0.008, 0.05], [s * 0.004, 0, 0.004], CHROME.color, 0.002, { code: CHROME.code });
    });
  }
}

function pipework(a: Carver): void {
  const polish = { code: CHROME.code } as const;
  for (const s of SIDES) {
    for (const ahead of MANIFOLDS) {
      a.cylinder(0.034, 0.012, spot(ahead, s * (follow(HALF, ahead) * 0.985), 0.44), CHROME.color, 0.004, 12, { ...polish, turn: [0, s * UP, 0] });
      a.tube([spot(ahead, s * (follow(HALF, ahead) - 0.01), 0.44), spot(ahead - 0.02, s * 0.45, 0.435), spot(ahead - 0.09, s * PIPE.side, PIPE.up + 0.03), spot(ahead - 0.16, s * PIPE.side, PIPE.up)], 0.02, CHROME.color, 8, polish);
    }
    a.tube([spot(MANIFOLDS[0] - 0.12, s * PIPE.side, PIPE.up), spot(-0.2, s * PIPE.side, PIPE.up), spot(-0.42, s * (PIPE.side + 0.03), PIPE.up - 0.01), spot(PIPE.end, s * (PIPE.side + 0.09), PIPE.up - 0.03)], 0.028, CHROME.color, 10, polish);
    a.lathe([[0.03, 0], [0.036, 0.03], [0.033, 0.035], [0.024, 0.03], [0.022, 0.004]], spot(PIPE.end + 0.015, s * (PIPE.side + 0.085), PIPE.up - 0.028), CHROME.color, 12, { ...polish, turn: [-UP, 0, 0], smooth: 60 });
    a.cylinder(0.023, 0.004, spot(PIPE.end + 0.005, s * (PIPE.side + 0.087), PIPE.up - 0.029), DARK.color, 0, 12, { turn: [-UP, 0, 0] });
    for (const ahead of [0.3, -0.24]) a.box([0.09, 0.022, 0.016], spot(ahead, s * (PIPE.side - 0.03), PIPE.up + 0.028), CHROME.color, 0.004, polish);
  }
}

function running(a: Carver): void {
  for (const { at, track } of [wheels.front, wheels.rear]) {
    a.tube([spot(at, -track, wheels.radius), spot(at, track, wheels.radius)], 0.022, DARK.color, 8);
    const spring = (lift: number, half: number) => a.box([half * 2, 0.05, 0.012], spot(at + 0.07, 0, wheels.radius - 0.05 - lift), CHROME.color, 0.003, { code: CHROME.code });
    [[0, 0.44], [0.014, 0.34], [0.028, 0.22]].forEach(([lift, half]) => spring(lift!, half!));
  }
}

function printed(a: Carver): void {
  for (const s of SIDES) {
    const [x, y, z] = hullAt(ROUNDEL.ahead, s > 0 ? ROUNDEL.angle : Math.PI - ROUNDEL.angle);
    a.at([x, y, z], [0, -s * ROUNDEL.lean, 0], () => {
      a.cylinder(ROUNDEL.radius, 0.012, [s * -0.004, 0, 0], CREAM.color, 0.003, 32, { turn: [0, s * UP, 0], code: CREAM.code });
      a.ring(ROUNDEL.radius - 0.012, 0.004, [s * 0.009, 0, 0], NAVY.color, 32, 4, [0, UP, 0]);
      a.print("7", 0.15, [s * 0.0095, 0, 0], NAVY.color, [0, 0, s * UP], 0.013);
    });
    for (const ahead of [-1.05, -0.75, -0.3, 0.25, 0.95]) a.box([0.012, 0.05, 0.03], spot(ahead, s * (follow(HALF, ahead) + 0.004), follow(BELLY, ahead) + 0.012), CHROME.color, 0.003, { code: CHROME.code });
    for (let k = 0; k < 6; k += 1) {
      const [vx, vy, vz] = hullAt(1.06 - k * 0.058, s > 0 ? 0.95 : Math.PI - 0.95, 0.001);
      a.at([vx, vy, vz], [0.3, s * 0.5, 0], () => a.quad(0.13, 0.026, [0, 0, 0.004], DARK.color, { turn: FACE_UP }));
      a.box([0.13, 0.012, 0.014], [vx, vy - 0.014, vz + 0.004], PAINTED.color, 0.004, { paint: true, turn: [0.3, s * 0.5, 0] });
    }
  }
  a.at(spot(1.425, 0, 0.485), [0, 0, 0], () => {
    a.box([0.25, 0.02, 0.2], [0, 0.004, -0.01], DARK.color, 0.03);
    for (const k of [-3, -2, -1, 0, 1, 2, 3]) a.box([0.009, 0.026, 0.19 - Math.abs(k) * 0.016], [k * 0.032, -0.008, -0.01], BRASS.color, 0.003, { code: BRASS.code });
    a.tube([[-0.125, -0.01, 0.05], [-0.13, -0.01, -0.03], [-0.07, -0.01, -0.12], [0.07, -0.01, -0.12], [0.13, -0.01, -0.03], [0.125, -0.01, 0.05], [0.06, -0.01, 0.1], [-0.06, -0.01, 0.1]], 0.011, BRASS.color, 6, { code: BRASS.code, isClosed: true });
  });
  a.lathe([[0.036, 0], [0.036, 0.012], [0.024, 0.018], [0.022, 0.034], [0.03, 0.04], [0.026, 0.05], [0, 0.056]], spot(1.24, 0, 0.665), BRASS.color, 16, { code: BRASS.code, smooth: 55 });
  a.at(spot(key.ahead, 0, key.up), [-key.lean, 0, 0], () => {
    a.cylinder(0.085, 0.05, [0, 0, -0.02], BRASS.color, 0.012, 20, { code: BRASS.code });
    a.cylinder(0.05, 0.006, [0, 0, 0.028], DARK.color, 0, 14);
    for (let k = 0; k < 4; k += 1) a.ball(0.009, [Math.cos((k + 0.5) * UP) * 0.067, Math.sin((k + 0.5) * UP) * 0.067, 0.03], CHROME.color, 1, { code: CHROME.code });
  });
}

function cockpit(a: Carver): void {
  a.box([0.74, HATCH.front - HATCH.rear + 0.6, 0.02], spot(0.02, 0, TRIM.floor), 0x6f5a3c);
  a.box([0.72, 0.03, 0.17], spot(0.15, 0, 0.77), PAINTED.color, 0.012, { paint: true, turn: [-0.3, 0, 0] });
  a.box([0.6, 0.03, 0.6], spot(HATCH.rear + 0.01, 0, 0.5), TRIM.hide, 0.01);
  bucketSeat(a, places[0]!, TRIM);
  carveDial(a, dials[0], 8);
  carveDial(a, dials[1], clockwork!.turns);
  a.at(spot(0.128, 0, 0.71), [-0.3, 0, 0], () => {
    a.box([0.19, 0.006, 0.045], [0, 0, 0], BRASS.color, 0.004, { code: BRASS.code });
    a.print("8 TURNS", 0.024, [0, -0.0042, 0], DARK.color, [0, 0, 0], 0.0022);
  });
  pedals(a, helm, 0.44, TRIM.floor);
  column(a, helm, [0.42, 0.58]);
}

export function drawKey(a: Carver): void {
  const finish = { code: BRASS.code } as const;
  a.lathe([[0.036, -0.06], [0.036, 0.03], [0.052, 0.036], [0.058, 0.048], [0.052, 0.06], [0.036, 0.068], [0.031, 0.1], [0.031, 0.15], [0.042, 0.158], [0.046, 0.17], [0.04, 0.182], [0.03, 0.19], [0.036, 0.22]], [0, 0, 0], BRASS.color, 18, { ...finish, smooth: 45 });
  for (const s of SIDES) {
    a.ring(0.122, 0.03, [s * 0.15, 0, 0.32], BRASS.color, 30, 7, [UP, 0, 0]);
    a.ring(0.122, 0.009, [s * 0.15, -0.026, 0.32], WORN, 30, 3, [UP, 0, 0]);
    a.ring(0.122, 0.009, [s * 0.15, 0.026, 0.32], WORN, 30, 3, [UP, 0, 0]);
    a.ball(0.02, [s * 0.302, 0, 0.32], WORN, 2, { ...finish, stretch: [0.8, 1.3, 1.3] });
  }
  a.box([0.1, 0.05, 0.16], [0, 0, 0.29], BRASS.color, 0.022, finish);
  for (const turn of [0, Math.PI]) a.at([0, 0, 0.29], [0, 0, turn], () => a.print("WIND", 0.032, [0, -0.0265, 0], ENGRAVED, [0, 0, 0], 0.0032));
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
  const lifted = ([x, y, z]: Vec): Vec => [x * 1.004, y, z + 0.003];
  const middle = columns / 2;
  a.tube(sheet.slice(1, -1).map((row) => lifted(row[middle]!)), 0.006, SEAM, 5);
  for (const row of [8, 21]) a.tube(sheet[row]!.slice(1, -1).map(lifted), 0.006, SEAM, 5);
  const roped = (column: number) => sheet.slice(2, -2).map((row) => between(row[column]!, row[column + (column === 0 ? 1 : -1)]!, 0.55)).map(([x, y, z]): Vec => [x * 1.012, y, z]);
  a.mirrored(() => a.tube(roped(0), 0.011, ROPE, 6));
  a.at(spot(key.ahead, 0, follow(COVER_TOP, key.ahead) + 0.004), [-0.12, 0, 0], () => {
    a.cylinder(0.075, 0.012, [0, 0, 0], DARK.color, 0, 28);
    a.lathe([[0.076, 0], [0.076, 0.014], [0.086, 0.022], [0.1, 0.016], [0.106, 0]], [0, 0, 0], BRASS.color, 32, { code: BRASS.code, smooth: 60, isOpen: true });
  });
  a.at(spot(1.6, 0.22, 0.4), [-0.12, 0.09, 0], () => {
    a.box([0.3, 0.006, 0.13], [0, 0, 0], CREAM.color, 0.002);
    a.cylinder(0.011, 0.008, [-0.128, 0.004, 0.04], BRASS.color, 0, 12, { code: BRASS.code, turn: [UP, 0, 0] });
    a.tube([[-0.128, -0.008, 0.04], [-0.14, 0.01, 0.12], [-0.1, 0.09, 0.2]], 0.004, ROPE, 4);
    a.write("NOT FOR HIRE", 0.028, [0.012, -0.005, 0.012], NAVY.color, [0, 0, 0], 0.0026);
    a.write("NO KEY", 0.02, [0.012, -0.005, -0.034], 0xb03a2e, [0, 0, 0], 0.002);
  });
  return a;
}

export function carveRacer(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(81, isFar ? 0 : 0.3), new Carver(82, 0)];
  shell(body, isFar);
  wings(body, isFar);
  lamps(body, glass, isFar);
  const pane = [0, 0.5, 1].map((t) => [-1, -0.5, 0, 0.5, 1].map((share): Vec => spot(0.24 - t * 0.07 - 0.07 * share * share, share * (0.22 - t * 0.04), 0.85 + t * 0.15 - 0.03 * share * share)));
  glass.sheet(pane, spot(0, 0, 0.9), () => ({ color: 0xffffff, code: CHROME.code }), 60);
  if (isFar) {
    body.box([0.46, 0.15, 0.6], spot(places[0]!.ahead - 0.235, 0, 0.6), TRIM.hide);
    carveFarWheels(body, wheels, wheels.width);
  } else {
    joinHalves(body);
    strapBonnet(body);
    pipework(body);
    running(body);
    printed(body);
    cockpit(body);
  }
  return { body, glass, doors: [], helm: carveHelm(helm.radius) };
}
