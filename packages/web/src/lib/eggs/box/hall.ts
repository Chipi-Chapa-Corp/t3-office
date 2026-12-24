import type { Carver } from "../../world/carver.ts";
import { blend, cross, unit, type Vec } from "../../world/sculptor.ts";
import { any, BRASS, disc, IRON, LIT, SIDES, TAU, turned, UP, WHITE } from "../../world/shopJoinery.ts";
import { arc, GLOSSY, POLISHED, screw } from "../../world/pieces/fittings.ts";
import { DAIS, DOORWAY, GALLERY, HALL, PANEL } from "./sizes.ts";

const [PLASTER, SEAM, CORAL, CORAL_DEEP, RIM, DISH, HEART] = [0x9a6a42, 0x5f3d26, 0xa87b52, 0x6b4329, 0x54351f, 0xb87430, 0xe8a552] as const;
const [PLATE, PLATE_WORN, GRATE, UNDER, BLUE, BLUE_DEEP, SKY] = [0x4b4642, 0x5a524b, 0x3a3634, 0x16110e, 0x1f4b86, 0x163561, 0xbfe2f4] as const;
const ROUNDEL = 0.36;
export const ROUNDELS = [0.72, 1.55, 2.38, 3.21, 4.04].flatMap((up, row) => (row % 2 ? [-0.48, 0.48] : [-0.96, 0, 0.96]).map((across) => ({ across, up })));

export function limb(a: Carver, path: readonly Vec[], radii: readonly number[], color: number, deep: number, sides = 10): void {
  const rows = path.map((p, i): Vec[] => {
    const [from, to] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
    const axis = unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const right = unit(cross(Math.abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], axis));
    const front = cross(axis, right);
    return Array.from({ length: sides + 1 }, (_, k): Vec => {
      const turn = ((k % sides) / sides) * TAU;
      const r = radii[i]! * (1 + 0.09 * Math.sin(turn * 3 + i * 0.9));
      const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
      return [p[0] + right[0] * c + front[0] * s, p[1] + right[1] * c + front[1] * s, p[2] + right[2] * c + front[2] * s];
    });
  });
  a.sheet(rows, null, (row, column) => ({ color: blend(color, deep, 0.5 + 0.5 * Math.sin((column / sides) * TAU * 3 + row * 0.7)) }), 85);
}

function smoothed(points: readonly (readonly [across: number, away: number, up: number, radius: number])[], steps: number): { readonly path: Vec[]; readonly radii: number[] } {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const spots = Array.from({ length: (points.length - 1) * steps + 1 }, (_, n) => {
    const i = Math.min(points.length - 2, Math.floor(n / steps));
    const share = n / steps - i;
    const [p, q, r, s] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return [0, 1, 2, 3].map((k) => 0.5 * (2 * q[k]! + (r[k]! - p[k]!) * share + (2 * p[k]! - 5 * q[k]! + 4 * r[k]! - s[k]!) * share ** 2 + (3 * q[k]! - p[k]! - 3 * r[k]! + s[k]!) * share ** 3)) as [number, number, number, number];
  });
  return { path: spots.map(([across, away, up]): Vec => [across, -away, up]), radii: spots.map(([, , , radius]) => radius) };
}

export function strut(a: Carver): void {
  const main = smoothed([[0, 6.5, -0.05, 0.36], [0, 6.34, 0.5, 0.25], [0, 6.2, 1.7, 0.19], [0, 6.02, 3.3, 0.18], [0, 5.3, 5.1, 0.19], [0, 3.9, 6.5, 0.17], [0, 2.1, 7.35, 0.2]], 4);
  limb(a, main.path, main.radii, CORAL, CORAL_DEEP, 12);
  for (const side of SIDES) {
    const branch = smoothed([[0, 6.2, 1.5, 0.13], [side * 0.22, 6.28, 2.1, 0.1], [side * 0.34, 6.36, 3, 0.075], [side * 0.3, 6.34, 4, 0.07], [side * 0.05, 5.86, 4.75, 0.08]], 3);
    limb(a, branch.path, branch.radii, CORAL, CORAL_DEEP, 8);
    const root = smoothed([[0, 6.25, 0.55, 0.13], [side * 0.3, 6.22, 0.22, 0.1], [side * 0.6, 6.3, -0.03, 0.08]], 3);
    limb(a, root.path, root.radii, CORAL, CORAL_DEEP, 8);
  }
}

export function wall(a: Carver): void {
  a.at([0, -HALL.apothem, 0], [0, 0, Math.PI], () => {
    a.box([PANEL + 0.1, 0.12, HALL.wall], [0, 0.12, HALL.wall / 2], PLASTER);
    for (const up of [0.3, 4.46]) a.box([PANEL, 0.07, 0.09], [0, 0.03, up], SEAM, 0.02);
    a.box([PANEL, 0.1, 0.24], [0, 0.03, 0.12], IRON, 0.02);
    for (const { across, up } of ROUNDELS) {
      a.at([across, 0.055, up], [UP, 0, 0], () => {
        turned(a, [[ROUNDEL + 0.055, 0], [ROUNDEL + 0.045, 0.035], [ROUNDEL + 0.012, 0.045], [ROUNDEL - 0.012, 0.02], [ROUNDEL - 0.02, -0.03]], [0, 0, 0], RIM, 26, GLOSSY);
        turned(a, [[ROUNDEL, -0.026], [0, -0.03]], [0, 0, 0], DISH, 26);
      });
    }
    for (const side of SIDES) for (const up of [0.3, 1.14, 1.97, 2.8, 3.63, 4.46]) screw(a, [side * 1.42, 0.05, up]);
  });
}

export function roundels(a: Carver): void {
  a.at([0, -HALL.apothem, 0], [0, 0, Math.PI], () => {
    for (const { across, up } of ROUNDELS) a.at([across, 0.055, up], [UP, 0, 0], () => {
      turned(a, [[ROUNDEL - 0.03, -0.012], [ROUNDEL * 0.62, -0.002], [ROUNDEL * 0.6, 0]], [0, 0, 0], DISH, 26, { glow: true, smooth: 20 });
      turned(a, [[ROUNDEL * 0.6, 0], [ROUNDEL * 0.3, 0.012], [0, 0.016]], [0, 0, 0], HEART, 22, LIT);
    });
  });
}

export function doorWall(a: Carver): void {
  const { half, height, deep } = DOORWAY;
  const jamb = PANEL / 2 - half;
  a.at([0, -HALL.apothem, 0], [0, 0, Math.PI], () => {
    for (const side of SIDES) {
      a.box([jamb, 0.12, HALL.wall], [side * (half + jamb / 2), 0.12, HALL.wall / 2], PLASTER);
      a.box([0.17, 0.26, height + 0.3], [side * (half + 0.09), 0, (height + 0.3) / 2], BLUE_DEEP, 0.02, GLOSSY);
      a.box([0.06, deep, height], [side * (half + 0.02), deep / 2 + 0.1, height / 2], BLUE_DEEP);
      for (const up of [2.95, 3.78, 4.44]) if (up < 4) a.at([side * 1.15, 0.055, up], [UP, 0, 0], () => turned(a, [[0.3, 0], [0.29, 0.035], [0.26, 0.045], [0.24, 0], [0, -0.01]], [0, 0, 0], RIM, 24, GLOSSY));
    }
    a.box([half * 2, 0.12, HALL.wall - height], [0, 0.12, (HALL.wall + height) / 2], PLASTER);
    a.box([half * 2 + 0.5, 0.3, 0.34], [0, 0, height + 0.19], BLUE, 0.025, GLOSSY);
    a.box([half * 2 + 0.1, 0.02, 0.22], [0, -0.155, height + 0.19], 0x0c1420, 0.008);
    a.write("OUTSIDE", 0.13, [0, -0.17, height + 0.19], WHITE, [0, 0, 0], 0.011, LIT);
    a.box([half * 2, deep, 0.04], [0, deep / 2 + 0.1, height + 0.02], BLUE_DEEP);
    a.quad(half * 2, height, [0, deep + 0.08, height / 2], SKY, LIT);
  });
}

export function doorLeaf(a: Carver): void {
  const { half, height } = DOORWAY;
  a.box([half - 0.008, 0.055, height - 0.03], [half / 2, 0, height / 2], BLUE, 0.008, GLOSSY);
  for (const [row, up] of [0.36, 0.9, 1.44].entries()) {
    a.box([half - 0.2, 0.016, 0.44], [half / 2, -0.032, up], BLUE_DEEP, 0.007, GLOSSY);
    a.box([half - 0.3, 0.012, 0.34], [half / 2, -0.042, up], BLUE, 0.005, GLOSSY);
    if (row === 1) a.cylinder(0.014, 0.17, [half - 0.06, -0.075, up - 0.085], BRASS, 0.004, 10, POLISHED);
  }
  a.box([half - 0.2, 0.012, 0.46], [half / 2, -0.031, 1.98], 0xf0f5f4, 0.004);
  for (let i = 0; i < 6; i += 1) a.quad(0.155, 0.19, [half / 2 + ((i % 3) - 1) * 0.183, -0.039, 1.87 + Math.floor(i / 3) * 0.22], 0xcfeaf2, LIT);
  for (const up of [0.2, 1.2, 2.2]) a.cylinder(0.014, 0.11, [0.008, -0.035, up], BRASS, 0.003, 8, POLISHED);
}

export function floor(a: Carver): void {
  const tiles = 24;
  disc(a, 6.75, 0.02, [0, 0, -0.16], UNDER, 48);
  for (let i = 0; i < tiles; i += 1) {
    const turn = ((i + 0.5) / tiles) * TAU;
    a.at([0, 0, 0], [0, 0, turn], () => {
      for (const [inner, outer] of [[3.86, 5.02], [5.06, 6.72]] as const) {
        const [near, far] = [Math.tan(Math.PI / tiles) * inner - 0.012, Math.tan(Math.PI / tiles) * outer - 0.012];
        a.plate([[-far, -outer], [far, -outer], [near, -inner], [-near, -inner]], 0.06, [0, 0, -0.06], i % 3 ? PLATE : PLATE_WORN, 0.012);
        for (const side of SIDES) a.cylinder(0.022, 0.006, [side * (near - 0.07), -inner - 0.09, 0], BRASS, 0.002, 8, POLISHED);
      }
    });
  }
  turned(a, [[3.84, -0.02], [3.84, 0.006], [3.78, 0.006], [3.78, -0.04]], [0, 0, 0], BRASS, 64, POLISHED);
  turned(a, [[3.76, -0.13], [3.02, -0.13]], [0, 0, 0], 0x7a3f16, 48, LIT);
  for (let i = 0; i < 96; i += 1) {
    const turn = (i / 96) * TAU;
    a.box([0.045, 0.76, 0.03], [Math.sin(turn) * 3.4, -Math.cos(turn) * 3.4, -0.016], GRATE, 0.004, { turn: [0, 0, turn] });
  }
  for (const radius of [3.2, 3.4, 3.6]) a.ring(radius, 0.012, [0, 0, -0.03], GRATE, 64, 5);
}

export function dais(a: Carver): void {
  const { radius, height } = DAIS;
  turned(a, [[radius, -0.1], [radius, 0.07], [radius - 0.035, 0.085]], [0, 0, 0], IRON, 64);
  turned(a, [[radius - 0.045, 0.08], [radius - 0.045, height - 0.09]], [0, 0, 0], 0xb9702c, 64, LIT);
  turned(a, [[radius - 0.035, height - 0.09], [radius, height - 0.075], [radius, height - 0.012], [radius - 0.03, height], [radius - 0.16, height], [radius - 0.17, height - 0.01]], [0, 0, 0], BRASS, 64, POLISHED);
  disc(a, radius - 0.16, 0.02, [0, 0, height - 0.035], UNDER, 48);
  for (let face = 0; face < 6; face += 1) a.at([0, 0, 0], [0, 0, (face / 6) * TAU], () => {
    for (const [inner, outer, tone] of [[1.02, 1.6, PLATE_WORN], [1.62, 2.2, PLATE], [2.22, 2.6, PLATE_WORN]] as const) {
      const [near, far] = [inner * Math.tan(Math.PI / 6) - 0.01, outer * Math.tan(Math.PI / 6) - 0.01];
      a.plate([[-far, -outer], [far, -outer], [near, -inner], [-near, -inner]], 0.03, [0, 0, height - 0.03], tone, 0.008);
    }
    const edge = arc(radius - 0.17, -UP - Math.PI / 6 + 0.004, -UP + Math.PI / 6 - 0.004, 10);
    a.plate([[Math.tan(Math.PI / 6) * 2.62 - 0.01, -2.62], [-Math.tan(Math.PI / 6) * 2.62 + 0.01, -2.62], ...edge], 0.03, [0, 0, height - 0.03], PLATE, 0.006);
    for (let i = 0; i < 7; i += 1) a.box([0.24, 0.022, 0.008], [0, -1.68 - i * 0.075, height + 0.002], 0x6d635a, 0.003);
  });
}

export function dome(a: Carver): void {
  const profile = [[6.72, 4.8], [6.6, 5.25], [6.05, 6.05], [5, 6.85], [3.5, 7.42], [2.1, 7.62]] as const;
  a.lathe(profile, [0, 0, 0], 0x5a3a26, 48, { isOpen: true, smooth: 70 });
  for (const [radius, up] of [[6.42, 5.3], [4.9, 6.8], [2.2, 7.5]] as const) a.ring(radius, 0.06, [0, 0, up], BRASS, 64, 7);
  disc(a, 2.2, 0.05, [0, 0, 7.6], 0x2e2019, 36);
  for (let i = 0; i < 12; i += 1) {
    const turn = (i / 12) * TAU;
    a.at([Math.sin(turn) * 1.55, -Math.cos(turn) * 1.55, 7.58], [Math.PI, 0, 0], () => disc(a, 0.19, 0.03, [0, 0, 0], HEART, 16, 0.008, LIT));
  }
  a.lathe([[0.62, 7.6], [0.58, 6.6], [0.5, 5.2], [0.46, 3.6], [0.5, 3.34], [0.44, 3.24], [0.36, 3.24]], [0, 0, 0], CORAL_DEEP, 24, { isOpen: true, smooth: 50 });
  for (const up of [3.42, 3.62, 5.2, 6.6]) a.ring(up > 5 ? 0.55 : 0.49, 0.032, [0, 0, up], BRASS, 28, 7);
  for (let i = 0; i < 6; i += 1) {
    const turn = ((i + 0.5) / 6) * TAU;
    a.tube([[Math.sin(turn) * 0.5, -Math.cos(turn) * 0.5, 3.7], [Math.sin(turn) * 0.62, -Math.cos(turn) * 0.62, 5.1], [Math.sin(turn) * 1.1, -Math.cos(turn) * 1.1, 6.6], [Math.sin(turn) * 1.7, -Math.cos(turn) * 1.7, 7.6]], 0.045, i % 2 ? IRON : 0x7a4a2a, 8);
  }
}

export function gallery(a: Carver): void {
  const { height, front, half, stair: [inner, outer], tread, steps } = GALLERY;
  const rim = Array.from({ length: 13 }, (_, i): readonly [number, number] => {
    const turn = -0.92 + (i / 12) * 1.84;
    return [Math.sin(turn) * 6.5, Math.cos(turn) * 6.5];
  });
  a.plate([[-half, front], [half, front], ...rim.toReversed()], 0.09, [0, 0, height - 0.09], PLATE, 0.01);
  for (let i = 0; i < 17; i += 1) a.box([0.05, 2.3, 0.012], [-4 + i * 0.5, front + 1.25, height + 0.003], i % 4 ? 0x3d3835 : 0x6d635a, 0.003);
  a.box([half * 2, 0.1, 0.13], [0, front, height - 0.065], BRASS, 0.02, POLISHED);
  a.box([half * 2, 0.06, height - 0.1], [0, front + 0.1, (height - 0.1) / 2], 0x2a211c);
  for (let i = 0; i < 9; i += 1) {
    const x = -2.8 + i * 0.7;
    a.at([x, front + 0.07, 0.48], [UP, 0, 0], () => {
      turned(a, [[0.25, 0], [0.24, 0.03], [0.2, 0.035], [0.18, 0]], [0, 0, 0], RIM, 22, GLOSSY);
      disc(a, 0.18, 0.012, [0, 0, 0], DISH, 20, 0.004, LIT);
    });
    if (i < 8) a.cylinder(0.035, height - 0.12, [x + 0.35, front + 0.02, 0.02], any(a, [0x8a5632, IRON, 0x6e6a62]), 0.006, 9);
  }
  for (const side of SIDES) for (let step = 1; step < steps; step += 1) {
    const [rise, y] = [step * (height / steps), front - (steps - step) * tread + tread / 2];
    a.box([outer - inner, tread + 0.03, 0.05], [(side * (inner + outer)) / 2, y, rise - 0.025], PLATE_WORN, 0.01);
    a.box([outer - inner, 0.03, 0.055], [(side * (inner + outer)) / 2, y - tread / 2, rise - 0.025], BRASS, 0.01, POLISHED);
    a.box([outer - inner - 0.04, tread, rise - 0.05], [(side * (inner + outer)) / 2, y, (rise - 0.05) / 2], 0x2a211c);
  }
  const rail = (from: number, to: number) => {
    const posts = Math.max(1, Math.round(Math.abs(to - from) / 0.8));
    for (let i = 0; i <= posts; i += 1) {
      const x = from + ((to - from) * i) / posts;
      a.cylinder(0.026, 0.98, [x, front + 0.06, height], IRON, 0.006, 9);
      a.ball(0.04, [x, front + 0.06, height + 1.01], BRASS, 2, POLISHED);
    }
    for (const [up, radius, color] of [[0.94, 0.03, BRASS], [0.62, 0.014, IRON], [0.32, 0.014, IRON]] as const) a.tube([[from, front + 0.06, height + up], [to, front + 0.06, height + up]], radius, color, 9, color === BRASS ? POLISHED : {});
  };
  rail(-inner + 0.04, inner - 0.04);
  for (const side of SIDES) {
    rail(side * (outer + 0.04), side * (half - 0.05));
    for (const x of [inner - 0.02, outer + 0.02]) {
      const foot: Vec = [side * x, front - (steps - 1) * tread, 0];
      a.cylinder(0.026, 1.05, foot, IRON, 0.006, 9);
      a.tube([[foot[0], foot[1], 1.03], [side * x, front + 0.06, height + 0.94]], 0.03, BRASS, 9, POLISHED);
      a.ball(0.045, [foot[0], foot[1], 1.07], BRASS, 2, POLISHED);
    }
  }
}

export function hatch(a: Carver): void {
  a.box([0.8, 0.8, 0.03], [0, 0, 0.018], GRATE, 0.008);
  for (let i = 0; i < 9; i += 1) a.box([0.68, 0.03, 0.022], [0, -0.32 + i * 0.08, 0.036], 0x5d554d, 0.005);
  a.ring(0.055, 0.009, [0.26, -0.26, 0.05], BRASS, 16, 6);
}

export function pit(a: Carver): void {
  a.box([0.84, 0.84, 0.012], [0, 0, 0.008], 0x0d0a08, 0.003);
  a.box([0.74, 0.74, 0.006], [0, 0, 0.016], 0x120e0b);
  a.box([0.42, 0.24, 0.15], [-0.12, 0.14, 0.095], 0xa8402c, 0.02, GLOSSY);
  a.tube([[-0.26, 0.14, 0.17], [-0.24, 0.14, 0.24], [0, 0.14, 0.24], [0.02, 0.14, 0.17]], 0.012, IRON, 7);
  for (const [x, y, turn, color] of [[0.2, 0.05, 0.5, 0x9aa0a4], [0.1, -0.2, -0.7, 0xc9a053], [-0.2, -0.16, 0.2, 0x9aa0a4]] as const) {
    a.box([0.26, 0.026, 0.014], [x, y, 0.03], color, 0.006, { turn: [0, 0, turn], ...POLISHED });
    a.ring(0.026, 0.009, [x + Math.cos(turn) * 0.14, y + Math.sin(turn) * 0.14, 0.03], color, 10, 5);
  }
  a.tube([[-0.36, -0.3, 0.03], [-0.1, -0.33, 0.045], [0.12, -0.05, 0.035], [0.34, 0.3, 0.03]], 0.014, 0x2f6f5a, 7);
}

export function lantern(a: Carver): void {
  a.box([0.014, 0.014, 1.9], [0, 0, -0.95], IRON);
  a.lathe([[0.03, 0], [0.13, -0.05], [0.2, -0.13], [0.21, -0.16]], [0, 0, -1.86], BRASS, 22, { isOpen: true, smooth: 60, ...POLISHED });
  a.ball(0.15, [0, 0, -2.09], 0xe6a860, 3, LIT);
  a.ring(0.155, 0.011, [0, 0, -2.09], BRASS, 22, 6);
}
