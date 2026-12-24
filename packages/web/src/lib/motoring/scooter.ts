import { Carver } from "../world/carver.ts";
import type { Vec } from "../world/sculptor.ts";
import { CHROME, CREAM, DARK, PAINTED, RUBBER, spot } from "../world/vehicles/bodyPlan.ts";
import { carveFarWheels, LENS, SIDES, STOP, TURN } from "../world/vehicles/trim.ts";
import type { CarvedMotor } from "./carving.ts";
import { carveDial } from "./interior.ts";
import { MODELS } from "./models.ts";

const { wheels, helm, dials } = MODELS.scooter;
const UP = Math.PI / 2;
const SADDLE = 0x7a4a33;
const PIPING = 0xe7c98f;
const RATTAN = 0xc99a5b;
const PAINT = { paint: true } as const;
const POLISH = { code: CHROME.code } as const;
const GLASS = { color: 0xffffff, code: CHROME.code } as const;

function shield(a: Carver, isFar: boolean): void {
  const rows = isFar ? 4 : 12;
  const inside = spot(0, 0, 0.45);
  const front = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const up = 0.27 + t * 0.58;
    const half = 0.215 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62) * 0.09 - Math.max(0, t - 0.75) * 0.56;
    const ahead = 0.42 - t * 0.09;
    return [-1, -0.9, -0.65, -0.3, 0, 0.3, 0.65, 0.9, 1].map((share) => spot(ahead + 0.11 * (1 - share * share), half * share, up));
  });
  a.sheet(front, inside, () => PAINTED, 60);
  a.sheet(front.map((row) => row.map(([x, y, z]): Vec => [x * 0.97, y + 0.018, z])), spot(3, 0, 0.45), () => CREAM, 60);
  if (isFar) return;
  const rim = [...front.map((row) => row[0]!), ...front.at(-1)!.slice(1, -1), ...front.toReversed().map((row) => row.at(-1)!)];
  a.tube(rim, 0.011, CHROME.color, 5, POLISH);
  a.box([0.24, 0.1, 0.24], spot(0.33, 0, 0.62), 0xffffff, 0.04, PAINT);
  a.box([0.05, 0.012, 0.016], spot(0.274, 0, 0.67), CHROME.color, 0.004, POLISH);
  for (const s of SIDES) a.box([0.016, 0.008, 0.2], [s * 0.05, -0.535, 0.55], CHROME.color, 0.003, { ...POLISH, turn: [0.15, 0, 0] });
}

function rump(a: Carver, isFar: boolean): void {
  a.lathe([[0.02, 0], [0.14, 0.02], [0.215, 0.14], [0.225, 0.28], [0.195, 0.39], [0.12, 0.43]], spot(-0.46, 0, 0.29), 0xffffff, isFar ? 7 : 20, { stretch: [0.84, 1.95, 1], smooth: 70, ...PAINT });
  for (const s of SIDES) {
    a.ball(0.155, spot(-0.54, s * 0.155, 0.46), 0xffffff, isFar ? 1 : 3, { stretch: [0.55, 1.75, 1.02], ...PAINT });
    if (isFar) continue;
    for (const k of [0, 1, 2, 3]) a.box([0.012, 0.1, 0.012], spot(-0.62, s * 0.24, 0.43 + k * 0.03), DARK.color, 0.003);
    a.tube([-0.3, -0.5, -0.72].map((ahead, i) => spot(ahead, s * (0.225 + (i === 1 ? 0.02 : 0)), 0.52)), 0.007, CHROME.color, 4, POLISH);
  }
  a.ball(0.17, spot(-0.27, 0, 0.75), SADDLE, isFar ? 1 : 3, { stretch: [0.86, 1.35, 0.3] });
  a.ball(0.17, spot(-0.6, 0, 0.79), SADDLE, isFar ? 1 : 3, { stretch: [0.84, 1.2, 0.3] });
  a.box([0.09, 0.03, 0.05], spot(-0.91, 0, 0.58), STOP.color, 0.012, { code: STOP.code });
  a.box([0.17, 0.012, 0.11], spot(-0.925, 0, 0.45), 0xf6f3ea, 0.004);
  a.mirrored(() => a.ball(0.026, spot(-0.86, 0.17, 0.53), TURN.color, 1, { code: TURN.code }));
  if (isFar) return;
  for (const ahead of [-0.27, -0.6]) a.ring(0.135, 0.006, spot(ahead, 0, ahead < -0.4 ? 0.785 : 0.745), PIPING, 22, 4);
  a.mirrored(() => a.tube([spot(-0.72, 0.1, 0.72), spot(-0.98, 0.1, 0.76), spot(-0.98, 0, 0.76)], 0.01, CHROME.color, 5, POLISH));
  a.tube([spot(-0.5, -0.13, 0.17), spot(-0.8, -0.14, 0.18), spot(-0.98, -0.14, 0.2)], 0.028, CHROME.color, 9, POLISH);
  for (const s of SIDES) a.tube([spot(-0.12, s * 0.09, 0.25), spot(-0.2, s * 0.2, 0.05)], 0.012, CHROME.color, 5, POLISH);
}

function floorboard(a: Carver, isFar: boolean): void {
  a.box([0.44, 0.56, 0.04], spot(0.17, 0, 0.27), 0xffffff, 0.015, PAINT);
  if (isFar) return;
  for (const s of [-0.14, -0.07, 0, 0.07, 0.14]) a.box([0.022, 0.46, 0.012], spot(0.17, s, 0.295), RUBBER.color, 0.003);
  a.mirrored(() => a.tube([spot(0.44, 0.215, 0.275), spot(-0.12, 0.225, 0.275)], 0.01, CHROME.color, 4, POLISH));
}

function carveBar(isFar: boolean): Carver {
  const a = new Carver(79, 0.2);
  a.tube([[0, 0, 0.02], [0, 0, -0.56]], 0.026, CHROME.color, 8, POLISH);
  a.tube([[0, 0, -0.56], [0.075, -0.03, -0.64], [0.075, -0.06, -0.86]], 0.02, CHROME.color, 6, POLISH);
  a.ball(0.19, [0, -0.07, -0.66], 0xffffff, isFar ? 1 : 3, { stretch: [0.48, 1.16, 0.7], ...PAINT });
  a.ball(0.09, [0, -0.03, 0], 0xffffff, isFar ? 1 : 2, { stretch: [1.3, 1.1, 0.95], ...PAINT });
  a.cylinder(0.066, 0.02, [0, -0.115, 0.004], CHROME.color, 0.006, isFar ? 6 : 16, { turn: [UP, 0, 0], ...POLISH });
  a.cylinder(0.058, 0.02, [0, -0.128, 0.004], LENS.color, 0.006, isFar ? 6 : 16, { turn: [UP, 0, 0], code: LENS.code });
  a.mirrored(() => {
    a.tube([[0.07, -0.01, 0], [0.2, 0, 0.012], [0.25, 0, 0.012]], 0.015, CHROME.color, 6, POLISH);
    a.tube([[0.25, 0, 0.012], [0.37, 0.004, 0.012]], 0.021, RUBBER.color, 8);
    a.ball(0.024, [0.2, -0.05, -0.02], TURN.color, 1, { code: TURN.code });
    if (isFar) return;
    a.tube([[0.24, -0.02, 0.005], [0.35, -0.055, 0.005]], 0.006, CHROME.color, 4, POLISH);
    a.tube([[0.2, 0, 0.02], [0.27, 0.01, 0.13], [0.31, 0.01, 0.19]], 0.007, CHROME.color, 4, POLISH);
    a.lathe([[0.03, -0.02], [0.052, -0.008], [0.055, 0.006], [0.046, 0.008]], [0.32, 0.01, 0.21], CHROME.color, 12, { turn: [-UP, 0, 0], smooth: 60, ...POLISH });
  });
  return a;
}

function hamper(a: Carver): void {
  a.box([0.34, 0.24, 0.22], spot(-0.88, 0, 0.885), RATTAN, 0.045);
  a.box([0.355, 0.255, 0.04], spot(-0.88, 0, 0.985), 0xa97a42, 0.015);
  for (const s of SIDES) a.box([0.03, 0.262, 0.235], spot(-0.88, s * 0.1, 0.888), 0x7a4530, 0.006);
}

export function carveScooter(isFar: boolean): CarvedMotor {
  const [body, glass] = [new Carver(77, isFar ? 0 : 0.35), new Carver(78, 0)];
  shield(body, isFar);
  floorboard(body, isFar);
  rump(body, isFar);
  const pane = [0, 0.5, 1].map((t) => [-1, -0.6, 0, 0.6, 1].map((share): Vec => spot(0.44 - t * 0.09 - 0.05 * share * share, share * (0.17 - t * 0.05), 1.03 + t * 0.24)));
  glass.sheet(pane, spot(0, 0, 1.1), () => GLASS, 60);
  if (isFar) {
    body.at(spot(helm.ahead, 0, helm.up), [helm.tilt, 0, 0], () => {
      body.tube([[0, 0, 0], [0, 0, -0.6]], 0.03, CHROME.color, 4, POLISH);
      body.ball(0.19, [0, -0.07, -0.66], 0xffffff, 1, { stretch: [0.48, 1.16, 0.7], ...PAINT });
      body.box([0.72, 0.03, 0.03], [0, 0, 0.012], RUBBER.color);
    });
    carveFarWheels(body, wheels, wheels.width);
  } else {
    hamper(body);
    body.box([0.24, 0.05, 0.12], spot(dials[0].ahead + 0.05, -0.005, dials[0].up - 0.03), 0xffffff, 0.02, { ...PAINT, turn: [-0.3, 0, 0] });
    carveDial(body, dials[0], 8);
    carveDial(body, dials[1], 4);
  }
  return { body, glass, doors: [], helm: carveBar(isFar) };
}
