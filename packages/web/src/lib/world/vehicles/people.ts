import type { Carver } from "../carver.ts";
import type { Vec } from "../sculptor.ts";
import { spot } from "./bodyPlan.ts";

export interface Person {
  readonly skin: number;
  readonly hair: number;
  readonly top: number;
  readonly style: "short" | "bob" | "bun" | "bald" | "long";
  readonly hat?: { readonly kind: "cap" | "beret" | "scarf" | "straw" | "helmet"; readonly color: number };
  readonly glasses?: number;
  readonly moustache?: true;
  readonly scarf?: number;
}

export const TOWNSPEOPLE = {
  professor: { skin: 0xf0c3a0, hair: 0xd9d6d0, top: 0x5d6b52, style: "bald", glasses: 0x2a3350, moustache: true },
  diva: { skin: 0xf3cbb0, hair: 0x5a3426, top: 0xf0e2c4, style: "bob", hat: { kind: "scarf", color: 0xd9534a }, glasses: 0x2a3350 },
  farmer: { skin: 0xdca27c, hair: 0x7b5a42, top: 0x3f6d8c, style: "short", hat: { kind: "beret", color: 0x2a3350 }, moustache: true },
  student: { skin: 0x9a6646, hair: 0x2a211f, top: 0xe0a33c, style: "bun" },
  nurse: { skin: 0xf0c3a0, hair: 0xb5552f, top: 0xe9eef0, style: "long" },
  father: { skin: 0xe2ac86, hair: 0x40302a, top: 0x9b4a3c, style: "short", glasses: 0x2a3350 },
  cabbie: { skin: 0xc98d66, hair: 0x2a211f, top: 0x2f4a6b, style: "short", hat: { kind: "cap", color: 0x2a3350 }, moustache: true },
  teacher: { skin: 0xc98d66, hair: 0x2a211f, top: 0xb5483c, style: "bob", glasses: 0x2a3350 },
  surfer: { skin: 0xe2ac86, hair: 0xe0b665, top: 0x57a39a, style: "long", scarf: 0xf4b24a },
  baker: { skin: 0xf0c3a0, hair: 0x7b5a42, top: 0xf6f1e4, style: "short", hat: { kind: "cap", color: 0xf6f1e4 }, scarf: 0xd9534a },
} as const satisfies Readonly<Record<string, Person>>;

export function carveFarHead(a: Carver, at: Vec, { skin, hair, style, hat }: Person): void {
  a.at(at, [0, 0, 0], () => {
    a.ball(0.118, [0, 0, 0], skin, 1, { stretch: [0.9, 0.98, 1.12] });
    if (style !== "bald") a.ball(0.128, [0, 0.02, style === "long" ? 0 : 0.03], hair, 1, { stretch: [0.98, 0.98, 1.02] });
    if (hat) a.ball(0.138, [0, 0.01, 0.06], hat.color, 1, { stretch: [1, 1, 0.8] });
  });
}

export function carveHead(a: Carver, at: Vec, person: Person): void {
  const { skin, hair, style, hat, glasses, moustache } = person;
  a.at(at, [0, 0, 0], () => {
    a.cylinder(0.05, 0.1, [0, 0.01, -0.16], skin, 0, 8);
    a.ball(0.118, [0, 0, 0], skin, 2, { stretch: [0.9, 0.98, 1.12] });
    a.ball(0.022, [0, -0.118, -0.012], skin, 1, { stretch: [0.8, 1, 1.2] });
    for (const s of [1, -1]) {
      a.ball(0.026, [s * 0.105, 0.005, -0.005], skin, 1, { stretch: [0.5, 0.9, 1.2] });
      a.ball(0.014, [s * 0.042, -0.104, 0.018], 0x2a2230, 1, { stretch: [0.9, 0.5, 1.2] });
    }
    if (style !== "bald") a.ball(0.126, [0, 0.016, 0.03], hair, 2, { stretch: [0.95, 0.98, 1.02], turn: [-0.42, 0, 0] });
    else for (const s of [1, -1]) a.ball(0.05, [s * 0.088, 0.045, -0.01], hair, 1, { stretch: [0.6, 1.1, 1] });
    if (style === "bob" || style === "long") a.ball(0.118, [0, 0.05, style === "long" ? -0.09 : -0.045], hair, 2, { stretch: [1.06, 0.68, style === "long" ? 1.5 : 1] });
    if (style === "bun") a.ball(0.06, [0, 0.06, 0.15], hair, 1);
    if (moustache) a.ball(0.042, [0, -0.108, -0.045], style === "bald" ? hair : 0x4a3429, 1, { stretch: [1.15, 0.45, 0.4] });
    if (glasses !== undefined) {
      for (const s of [1, -1]) a.cylinder(0.034, 0.012, [s * 0.043, -0.108, 0.018], glasses, 0, 8, { turn: [Math.PI / 2, 0, 0] });
      a.box([0.2, 0.09, 0.012], [0, -0.065, 0.024], glasses);
    }
    if (hat) carveHat(a, hat);
  });
}

function carveHat(a: Carver, { kind, color }: NonNullable<Person["hat"]>): void {
  if (kind === "cap") {
    a.lathe([[0.118, 0], [0.128, 0.045], [0.1, 0.085], [0, 0.1]], [0, 0.012, 0.045], color, 12, { smooth: 60 });
    a.box([0.16, 0.09, 0.012], [0, -0.14, 0.05], color, 0.005, { turn: [0.2, 0, 0] });
  } else if (kind === "beret") {
    a.lathe([[0.1, 0], [0.15, 0.03], [0.13, 0.06], [0, 0.075]], [0.02, 0.012, 0.075], color, 12, { smooth: 70, turn: [0.12, 0.22, 0] });
  } else if (kind === "straw") {
    a.lathe([[0.21, 0], [0.11, 0.012], [0.105, 0.085], [0, 0.1]], [0, 0.01, 0.07], color, 14);
  } else if (kind === "helmet") {
    a.lathe([[0.142, 0], [0.15, 0.06], [0.11, 0.13], [0, 0.16]], [0, 0.012, 0.01], color, 12, { smooth: 70 });
  } else {
    a.ball(0.136, [0, 0.022, 0.022], color, 2, { stretch: [0.96, 0.96, 1.06], turn: [-0.35, 0, 0] });
    a.ball(0.03, [0, -0.07, -0.13], color, 1);
  }
}

const SHOULDER_HALF = 0.165;
const LAP = 0x39435e;

export interface Sitting {
  readonly ahead: number;
  readonly side: number;
  readonly hip: number;
  readonly hands: readonly [ahead: number, up: number, spread: number];
  readonly lean: number;
  readonly size: number;
}

export function carveSitter(a: Carver, person: Person, { ahead, side, hip, hands, lean, size }: Sitting, isFar: boolean): void {
  const forward = (up: number) => ahead - 0.06 + Math.tan(lean) * up;
  a.at(spot(ahead - 0.06, side, hip), [lean, 0, 0], () => {
    a.lathe([[0.13, -0.04], [0.155, 0.06], [0.16, 0.22], [0.185, 0.38], [0.15, 0.48], [0.055, 0.53]].map(([r, z]) => [r! * size, z! * size] as const), [0, 0, 0], person.top, isFar ? 6 : 10, { stretch: [1.08, 0.72, 1], smooth: 70 });
    if (person.scarf !== undefined) a.lathe([[0.07, 0], [0.085, 0.03], [0.065, 0.07]], [0, 0, 0.49 * size], person.scarf, 9, { smooth: 70 });
  });
  for (const s of [1, -1]) {
    const from = spot(forward(0.42 * size), side + s * SHOULDER_HALF * size, hip + 0.42 * size);
    const hand = spot(hands[0], side + s * hands[2], hands[1]);
    const elbow = spot((forward(0.42 * size) + hands[0]) / 2 - 0.02, side + s * Math.max(0.23 * size, hands[2]), Math.min(hip + 0.2 * size, (hip + 0.42 * size + hands[1]) / 2 - 0.05));
    a.tube([from, elbow, hand], 0.045 * size, person.top, isFar ? 4 : 7);
    a.ball(0.042, hand, person.skin, 1);
  }
  (isFar ? carveFarHead : carveHead)(a, spot(forward(0.695 * size), side, hip + 0.695 * size), person);
}

export function carveDriver(a: Carver, person: Person, [ahead, side, hip]: readonly [number, number, number], wheel: readonly [ahead: number, up: number], size = 1): void {
  carveSitter(a, person, { ahead, side, hip, hands: [wheel[0] - 0.02, wheel[1] + 0.05, 0.15], lean: -0.14, size }, false);
  for (const s of [1, -1]) a.tube([spot(ahead, side + s * 0.09, hip + 0.03), spot(ahead + 0.36, side + s * 0.11, hip + 0.1), spot(ahead + 0.55, side + s * 0.1, hip - 0.2)], 0.062 * size, LAP, 6);
}
