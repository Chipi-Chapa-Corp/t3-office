import { blade, BodyForm, oval, type Station } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import { LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { SIDES } from "../../world/shopJoinery.ts";

const [COAL, SHEEN, NIGHT, VIOLET] = [{ color: 0x1c1e26 }, { color: 0x20242f }, { color: 0x14161d }, { color: 0x211f2a }] as const;
const [BILL, HORN, EYE] = [0x2c2d33, 0x44454c, 0x0b0c10] as const;

const BODY: readonly Station[] = [
  [[0, 0.155, 0.105], 0, 0],
  [[0, 0.14, 0.112], 0.026, 0.016, 0.022],
  [[0, 0.085, 0.148], 0.06, 0.046, 0.062],
  [[0, 0.025, 0.196], 0.082, 0.06, 0.082],
  [[0, -0.028, 0.25], 0.078, 0.056, 0.078],
  [[0, -0.052, 0.3], 0.058, 0.046, 0.054],
  [[0, -0.062, 0.338], 0.045, 0.041, 0.042],
  [[0, -0.09, 0.36], 0.041, 0.036, 0.037],
  [[0, -0.124, 0.358], 0.028, 0.023, 0.024],
  [[0, -0.142, 0.353], 0, 0],
];

export function raven(): Carver {
  const a = new Carver(9251, 0.12);
  const body = new BodyForm(BODY);
  a.mirrored(() => {
    body.draw(a, 12, 1, COAL);
    new BodyForm([
      [[0, -0.108, 0.357], 0, 0], [[0, -0.118, 0.3565], 0.0195, 0.021, 0.004], [[0, -0.15, 0.3545], 0.0155, 0.0195, 0.003],
      [[0, -0.182, 0.348], 0.0095, 0.015, 0.002], [[0, -0.202, 0.337], 0.0045, 0.0085, 0.001], [[0, -0.209, 0.326], 0, 0],
    ]).draw(a, 8, 1, { color: BILL, code: LACQUER_CODE });
    new BodyForm([[[0, -0.108, 0.352], 0, 0], [[0, -0.118, 0.352], 0.0175, 0.003, 0.014], [[0, -0.16, 0.3505], 0.0115, 0.002, 0.0095], [[0, -0.188, 0.3445], 0, 0]]).draw(a, 6, 1, { color: HORN, code: LACQUER_CODE });
  });
  for (let i = 0; i < 6; i += 1) {
    const [along, around] = [4.95 + (i % 3) * 0.36, 1 + (i - 2.5) * 0.09];
    const wide = 0.052;
    body.plume(a, [[along + 0.55, around, 0], [along + 0.1, around, wide], [along - 0.42, around, 0]], 0.0035 + (i % 3) * 0.0015, 0.002, i % 2 ? SHEEN : COAL);
  }
  for (const side of SIDES) {
    const facing = (around: number) => (side > 0 ? around : 1 - around);
    const plume = (from: readonly [number, number], to: readonly [number, number], wide: number, lift: number, skin: Skin) => {
      const row = (share: number, width: number) => [from[0] + (to[0] - from[0]) * share, facing(from[1] + (to[1] - from[1]) * share), width] as const;
      body.plume(a, [row(0, 0), row(0.12, wide * 0.8), row(0.86, wide * 0.8), row(1, 0)], lift, 0.0035, skin);
    };
    for (let i = 0; i < 3; i += 1) {
      const tip: Vec = [side * (0.026 - i * 0.005), 0.215 + i * 0.033, 0.062 - i * 0.02];
      blade(a, [[[side * (0.062 - i * 0.004), 0.05, 0.16 + i * 0.009], 0], [[side * (0.062 - i * 0.005), 0.085, 0.142 + i * 0.006], 0.012], [[side * (0.046 - i * 0.004), 0.155, 0.101 - i * 0.002], 0.0135], [tip, 0]], [side * 0.45, 0.45, 0.77], [side * 0.88, -0.2, -0.4], 0.004, i % 2 ? NIGHT : COAL);
    }
    for (let i = 0; i < 3; i += 1) plume([3.7 - i * 0.08, 0.245 + i * 0.075], [1.55 - i * 0.2, 0.31 + i * 0.06], 0.052, 0.009 + i * 0.002, i % 2 ? SHEEN : COAL);
    for (let i = 0; i < 3; i += 1) plume([4.3 - i * 0.06, 0.24 + i * 0.08], [2.85 - (i % 2) * 0.14, 0.265 + i * 0.075], 0.056, 0.016 + i * 0.0015, i % 2 ? COAL : VIOLET);
    body.pad(a, 4.25, facing(0.31), oval(10, 0.62, 0.105), 0.022, COAL, 0.004, [0.7]);
    a.ball(0.0098, [side * 0.0365, -0.0985, 0.369], 0x4a5268, 1, { stretch: [0.5, 1.05, 1.05] });
    a.ball(0.0078, [side * 0.0382, -0.0992, 0.369], EYE, 1, { stretch: [0.72, 1, 1], code: LACQUER_CODE });
    a.ball(0.0021, [side * 0.0425, -0.1025, 0.372], 0xffffff, 1);
    a.tube([[side * 0.041, -0.088, 0.3765], [side * 0.0395, -0.1, 0.3795], [side * 0.034, -0.1125, 0.3755]], 0.0034, NIGHT.color, 4);
    const hip = side * 0.034;
    new BodyForm([[[hip, 0.028, 0.15], 0, 0], [[hip, 0.024, 0.135], 0.026, 0.032], [[hip, 0.02, 0.094], 0.017, 0.021], [[hip, 0.022, 0.07], 0, 0]]).draw(a, 7, 1, COAL);
    a.tube([[hip, 0.022, 0.09], [hip, 0.026, 0.05], [hip, 0.014, 0.009]], 0.0062, HORN, 5);
    for (const turn of [-0.42, 0, 0.42, Math.PI]) {
      const [x, y] = [Math.sin(turn), -Math.cos(turn)];
      const long = turn === Math.PI ? 0.03 : 0.046;
      const at = (share: number, z: number): Vec => [hip + x * long * share, 0.012 + y * long * share, z];
      new BodyForm([[at(-0.1, 0.007), 0, 0], [at(0.1, 0.007), 0.0062, 0.0055, 0.006], [at(0.8, 0.0055), 0.0046, 0.004], [at(1.25, 0.001), 0, 0]], [-y, x, 0]).draw(a, 5, 1, (row) => ({ color: row === 2 ? EYE : HORN }));
    }
  }
  for (let i = 0; i < 5; i += 1) {
    const fan = (i - 2) * 0.13;
    const lift = -Math.abs(i - 2) * 0.004;
    blade(a, [[[fan * 0.06, 0.1, 0.128 + lift], 0], [[fan * 0.09, 0.125, 0.112 + lift], 0.012], [[fan * 0.24, 0.25, 0.036 + lift], 0.016], [[fan * 0.27, 0.276, 0.0215 + lift], 0]], [1, -fan * 0.8, 0], [0, 0.5, 0.86], 0.004, i % 2 ? COAL : NIGHT);
  }
  return a;
}
