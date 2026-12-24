import type { Recipes } from "../../venues/venue.ts";
import { blade, BodyForm, oval, ribbon, type Station } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { SIDES } from "../../world/shopJoinery.ts";
import { GOOSE } from "../joints.ts";

const [DOWN, FEATHER, SHADED, QUILL] = [{ color: 0xf2eee5 }, { color: 0xe9e7e2 }, { color: 0xd5d8dd }, { color: 0xbfc5cf }] as const;
const [ORANGE, DEEP, INK, GUM, BRASS, RIBBON] = [0xf28a25, 0xd96f1c, 0x14161b, 0xd9626a, 0xd68f28, 0xb8323a] as const;

const BODY: readonly Station[] = [
  [[0, 0.372, 0.425], 0, 0, 0],
  [[0, 0.35, 0.417], 0.036, 0.01, 0.012],
  [[0, 0.28, 0.388], 0.066, 0.036, 0.044],
  [[0, 0.17, 0.35], 0.112, 0.08, 0.1],
  [[0, 0.05, 0.335], 0.146, 0.118, 0.137],
  [[0, -0.07, 0.345], 0.15, 0.115, 0.142],
  [[0, -0.16, 0.355], 0.126, 0.082, 0.132],
  [[0, -0.226, 0.35], 0.088, 0.055, 0.088],
  [[0, -0.264, 0.345], 0, 0, 0],
];

const NECK: readonly Station[] = [
  [[0, 0.05, -0.085], 0, 0],
  [[0, 0.03, -0.06], 0.086, 0.07, 0.086],
  [[0, 0.004, 0.008], 0.068, 0.062, 0.062],
  [[0, -0.022, 0.075], 0.05, 0.046, 0.046],
  [[0, -0.026, 0.145], 0.0405, 0.038, 0.039],
  [[0, -0.008, 0.222], 0.0355, 0.034, 0.035],
  [[0, 0.006, 0.292], 0.0355, 0.034, 0.036],
  [[0, 0, 0.352], 0.034, 0.03, 0.036],
  [[0, -0.008, 0.376], 0, 0],
];

const HEAD: readonly Station[] = [
  [[0, 0.056, 0.356], 0, 0],
  [[0, 0.046, 0.358], 0.026, 0.026, 0.028],
  [[0, 0.012, 0.366], 0.045, 0.045, 0.044],
  [[0, -0.032, 0.366], 0.0425, 0.04, 0.041],
  [[0, -0.07, 0.356], 0.033, 0.029, 0.029],
  [[0, -0.092, 0.35], 0, 0],
];

const BILL: readonly Station[] = [
  [[0, -0.05, 0.352], 0, 0],
  [[0, -0.056, 0.352], 0.036, 0.031, -0.006],
  [[0, -0.086, 0.347], 0.031, 0.0255, -0.007],
  [[0, -0.12, 0.3425], 0.0265, 0.016, -0.005],
  [[0, -0.15, 0.341], 0.023, 0.0105, -0.003],
  [[0, -0.167, 0.3405], 0.014, 0.007, -0.0005],
  [[0, -0.174, 0.34], 0, 0],
];

const JAW: readonly Station[] = [
  [[0, 0.012, 0], 0, 0],
  [[0, 0.008, 0], 0.031, 0.002, 0.018],
  [[0, -0.03, -0.001], 0.027, 0.002, 0.014],
  [[0, -0.066, -0.002], 0.022, 0.002, 0.008],
  [[0, -0.086, -0.002], 0.013, 0.001, 0.004],
  [[0, -0.092, -0.002], 0, 0],
];

const body = new BodyForm(BODY);
const [OUT, HIGH, AHEAD] = GOOSE.shoulder;

function goose(): Carver {
  const a = new Carver(9201, 0.3);
  a.mirrored(() => {
    body.draw(a, 18, 1, DOWN);
    body.pad(a, body.whereY(0.02), 0.055, oval(10, 0.95, 0.052), 0.013, DOWN, 0.004, [0.72]);
    const hip = body.whereY(-0.005);
    body.pad(a, hip, 0.115, oval(10, 0.75, 0.075), 0.021, DOWN, 0.004, [0.72]);
  });
  for (const [i, turn] of [-0.5, 0.5, -0.24, 0.24, 0].entries()) {
    const [out, back] = [Math.sin(turn), Math.cos(turn)];
    const at = (reach: number): Vec => [out * reach, 0.25 + back * reach, 0.402 + reach * 0.3 + i * 0.0035];
    blade(a, [[at(0), 0.016], [at(0.1), 0.028], [at(0.145), 0.017], [at(0.158), 0]], [back, -out, 0], [0, 0, 1], 0.005, i < 2 ? SHADED : FEATHER);
  }
  return a;
}

const wing = (side: -1 | 1) => () => {
  const a = new Carver(side < 0 ? 9203 : 9202, 0.12);
  const facing = (around: number) => (side > 0 ? around : 1 - around);
  const plume = (from: readonly [number, number], to: readonly [number, number], wide: number, lift: number, skin: typeof DOWN | typeof QUILL | typeof SHADED | typeof FEATHER) => {
    const row = (share: number, width: number) => [body.whereY(from[0] + (to[0] - from[0]) * share), facing(from[1] + (to[1] - from[1]) * share), width] as const;
    body.plume(a, [row(0, 0), row(0.12, wide * 0.8), row(0.86, wide * 0.86), row(1, 0)], lift, 0.0045, skin, true);
  };
  a.at([-side * OUT, AHEAD, -HIGH], [0, 0, 0], () => {
    for (let i = 0; i < 5; i += 1) plume([0.09 + i * 0.012, 0.3 + i * 0.026], [0.345 + i * 0.012 - (i === 0 ? 0.03 : 0), 0.4 + i * 0.014], 0.028, 0.009 + i * 0.0035, i < 2 ? QUILL : SHADED);
    for (let i = 0; i < 5; i += 1) plume([-0.03 + i * 0.007, 0.226 + i * 0.048], [0.175 + i * 0.026, 0.266 + i * 0.043], 0.035, 0.016 + i * 0.003, i % 2 ? FEATHER : SHADED);
    for (let i = 0; i < 5; i += 1) plume([-0.085 + i * 0.005, 0.214 + i * 0.05], [0.055 + i * 0.014 + (i % 2) * 0.012, 0.232 + i * 0.049], 0.036, 0.026 + i * 0.002, FEATHER);
    body.pad(a, body.whereY(-0.075), facing(0.31), oval(12, 0.78, 0.125, (turn) => 1 + 0.05 * Math.sin(turn * 5)), 0.036, DOWN, -0.01, [0.74], true);
  });
  return a;
};


function neck(): Carver {
  const a = new Carver(9204, 0.12);
  const [stem, head, bill] = [new BodyForm(NECK), new BodyForm(HEAD), new BodyForm(BILL)];
  a.mirrored(() => {
    stem.draw(a, 12, 1, DOWN);
    head.draw(a, 14, 2, DOWN);
    bill.draw(a, 10, 1, (row) => ({ color: row > 3 ? DEEP : ORANGE }));
  });
  for (const side of SIDES) {
    a.at([side * 0.0385, -0.026, 0.378], [0.1, 0, side * -0.12], () => {
      a.ball(0.0105, [side * 0.0028, -0.0006, -0.0006], INK, 2, { stretch: [0.6, 1, 1] });
      a.ball(0.0024, [side * 0.0085, -0.0045, 0.0035], 0xffffff, 1);
    });
    a.at([side * 0.0395, -0.027, 0.3855], [0.34, side * 0.2, side * -0.1], () => a.ball(0.0155, [0, 0, 0], DOWN.color, 1, { stretch: [0.62, 1.25, 0.46] }));
    ribbon(a, [bill.spot(3.05, 0.5 - side * 0.09, 0.0007), bill.spot(2.6, 0.5 - side * 0.09, 0.0007)], () => [side * 0.4, -0.3, 1], 0.0021, { color: INK }, [0, -0.1, 0.3]);
    a.tube([[side * 0.0345, -0.05, 0.3575], [side * 0.034, -0.062, 0.3505], [side * 0.0305, -0.086, 0.346], [side * 0.0245, -0.13, 0.3415]], 0.0026, DEEP, 4);
  }
  return a;
}

function jaw(): Carver {
  const a = new Carver(9205, 0.05);
  a.mirrored(() => {
    new BodyForm(JAW).draw(a, 8, 1, { color: ORANGE });
    new BodyForm([[[0, 0.004, 0.0015], 0, 0], [[0, -0.004, 0.0015], 0.014, 0.0035], [[0, -0.045, 0.002], 0.011, 0.0035], [[0, -0.07, 0.0015], 0, 0]]).draw(a, 6, 1, { color: GUM });
  });
  return a;
}

function leg(): Carver {
  const a = new Carver(9206, 0.06);
  new BodyForm([[[0, 0.012, 0.03], 0, 0], [[0, 0.01, 0.012], 0.034, 0.045, 0.045], [[0, 0.012, -0.03], 0.027, 0.033, 0.033], [[0, 0.016, -0.062], 0.0165, 0.018, 0.018], [[0, 0.017, -0.072], 0, 0]]).draw(a, 8, 1, DOWN);
  new BodyForm([[[0, 0.014, -0.05], 0, 0], [[0, 0.0155, -0.055], 0.0105, 0.011], [[0, 0.018, -0.092], 0.0095, 0.0105], [[0, 0.022, -0.103], 0.0125, 0.0135], [[0, 0.018, -0.116], 0.0095, 0.0105], [[0, 0.006, -0.17], 0.009, 0.01], [[0, 0, -0.187], 0.0125, 0.0135], [[0, -0.002, -0.196], 0, 0]]).draw(a, 7, 1, { color: ORANGE });
  const toe = (turn: number, long: number): Vec => [Math.sin(turn) * long, -Math.cos(turn) * long, -0.194];
  const web = [toe(-0.56, 0.104), toe(-0.3, 0.09), toe(0, 0.118), toe(0.3, 0.09), toe(0.56, 0.104), toe(1.3, 0.016), toe(Math.PI, 0.012), toe(-1.3, 0.016)];
  a.plate(web.map(([x, y]) => [x, y] as const), 0.005, [0, 0, -0.1995], DEEP);
  for (const [turn, long] of [[-0.56, 0.112], [0, 0.126], [0.56, 0.112], [Math.PI, 0.034]] as const) {
    const [side, up] = [Math.sin(turn), Math.cos(turn)];
    const at = (share: number, z: number): Vec => [side * long * share, -up * long * share, z];
    new BodyForm([[at(-0.04, -0.19), 0, 0], [at(0.08, -0.19), 0.0095, 0.009], [at(0.8, -0.1935), 0.0072, 0.0062], [at(1, -0.197), 0, 0]], [up, side, 0]).draw(a, 5, 1, { color: ORANGE });
  }
  return a;
}

function bell(): Carver {
  const a = new Carver(9207, 0.05);
  a.tube([[0, -0.001, 0.006], [0.0135, 0.003, -0.004], [0.0155, 0, -0.026], [0, 0, -0.049], [-0.0155, 0, -0.026], [-0.0135, -0.003, -0.004]], 0.0028, RIBBON, 4, { isClosed: true });
  a.ring(0.0072, 0.0022, [0, 0, -0.052], BRASS, 6, 3, [Math.PI / 2, 0, Math.PI / 2]);
  a.lathe([[0.031, 0.001], [0.0295, 0.006], [0.0225, 0.0165], [0.0205, 0.031], [0.013, 0.0405], [0, 0.046]], [0, 0, -0.1], BRASS, 12, { smooth: 60, isOpen: true });
  a.lathe([[0.029, 0.002], [0, 0.014]], [0, 0, -0.1], 0x5f3f12, 12, { isOpen: true });
  a.ball(0.0075, [0, 0, -0.1005], 0x9a6f22, 1);
  return a;
}

export const GOOSE_PIECES = {
  goose,
  goose_neck: neck,
  goose_beak_low: jaw,
  goose_wing_left: wing(1),
  goose_wing_right: wing(-1),
  goose_leg: leg,
  goose_bell: bell,
} satisfies Recipes;
