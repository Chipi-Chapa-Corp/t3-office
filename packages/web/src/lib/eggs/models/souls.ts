import type { Recipes } from "../../venues/venue.ts";
import { BodyForm } from "../../world/bodyForm.ts";
import { Carver } from "../../world/carver.ts";
import { flame } from "../../world/eggProps/flames.ts";
import { CHROME_CODE, GLOW_CODE, LACQUER_CODE, type Vec } from "../../world/sculptor.ts";
import { LIT, SIDES, TAU, UP } from "../../world/shopJoinery.ts";

const [GOLD, PALE, DEEP, TEAL, FOAM, AMBER, EMBER] = [0xd98c26, 0xffc661, 0x6d410f, 0x12a79c, 0x74e6d6, 0xe79a22, 0xcf6d12] as const;
const GILT = { code: LACQUER_CODE } as const;
const FLUTES = 8;

function urn(): Carver {
  const a = new Carver(9221, 0.14);
  a.lathe([[0.106, 0], [0.104, 0.012], [0.062, 0.036], [0.042, 0.07], [0.056, 0.093], [0.045, 0.106], [0.06, 0.118]], [0, 0, 0], GOLD, 12, { smooth: 78, isOpen: true, ...GILT });
  const belly = [[0.056, 0.112], [0.108, 0.146], [0.147, 0.21], [0.156, 0.278]] as const;
  a.loft(
    belly.map(([radius, height], row) => Array.from({ length: FLUTES * 2 }, (_, i): Vec => {
      const [angle, reach] = [(i / (FLUTES * 2)) * TAU, radius * (i % 2 && row > 0 && row < 3 ? 0.93 : 1)];
      return [Math.cos(angle) * reach, Math.sin(angle) * reach, height];
    })),
    [0, 0, 0.2],
    () => ({ color: GOLD, code: LACQUER_CODE }),
    75,
  );
  a.lathe([[0.154, 0.274], [0.164, 0.286], [0.155, 0.296], [0.155, 0.33], [0.161, 0.34], [0.098, 0.386], [0.077, 0.414], [0.089, 0.447], [0.125, 0.474], [0.112, 0.483], [0.072, 0.44]], [0, 0, 0], GOLD, 16, { smooth: 78, isOpen: true, ...GILT });
  for (let i = 0; i < 8; i += 1) {
    a.at([0, 0, 0.312], [0, 0, ((i + 0.5) / 8) * TAU], () => {
      a.lathe([[0.019, 0], [0, 0.009]], [0, -0.1525, 0], i % 2 ? TEAL : DEEP, 4, { turn: [UP, 0, 0], isOpen: true, glow: i % 2 === 1 });
    });
  }
  for (const side of SIDES) {
    const path: readonly Vec[] = [[0.146, 0, 0.352], [0.19, 0, 0.372], [0.214, 0, 0.41], [0.204, 0, 0.45], [0.168, 0, 0.462], [0.148, 0, 0.44], [0.16, 0, 0.422], [0.176, 0, 0.43]];
    new BodyForm(path.map(([x, y, z], i) => [[side * x, y, z], i === 0 || i === 7 ? 0 : 0.0118, i === 0 || i === 7 ? 0 : 0.0118] as const), [0, 1, 0]).draw(a, 5, 1, { color: GOLD, ...GILT }, 120);
    a.ball(0.017, [side * 0.176, 0, 0.431], PALE, 1, { code: CHROME_CODE });
  }
  a.lathe([[0.086, 0.448], [0.05, 0.462], [0, 0.468]], [0, 0, 0], TEAL, 12, { smooth: 80, isOpen: true, ...LIT });
  for (let i = 0; i < 3; i += 1) {
    const angle = (i / 3) * TAU + 0.4;
    flame(a, [Math.cos(angle) * 0.038, Math.sin(angle) * 0.038, 0.448], 0.0165 + a.random() * 0.004, 0.052 + a.random() * 0.03, 2, i % 2 ? FOAM : TEAL, 5);
  }
  flame(a, [0, 0, 0.45], 0.026, 0.1, 2.6, FOAM, 6);
  return a;
}

function orb(): Carver {
  const a = new Carver(9222, 0);
  flame(a, [0, 0, -0.1], 0.082, 0.245, 2.4, TEAL, 9);
  flame(a, [0.012, -0.052, -0.066], 0.043, 0.13, 1.6, FOAM, 6);
  for (let i = 0; i < 4; i += 1) {
    const from = (i / 4) * TAU + a.random() * 0.5;
    const spiral = Array.from({ length: 6 }, (_, k): Vec => {
      const [share, reach] = [k / 5, 0.082 + Math.sin((k / 5) * Math.PI) * 0.026];
      return [Math.cos(from + share * 1.7) * reach, Math.sin(from + share * 1.7) * reach, -0.085 + share * (0.15 + (i % 2) * 0.03)];
    });
    new BodyForm(spiral.map((at, k) => [at, [0, 0.0085, 0.0135, 0.0125, 0.008, 0][k]!, [0, 0.0075, 0.011, 0.01, 0.0065, 0][k]!] as const), [0, 0, 1]).draw(a, 4, 1, { color: i % 2 ? EMBER : AMBER, code: GLOW_CODE }, 180);
  }
  for (let i = 0; i < 3; i += 1) a.ball(0.006 + a.random() * 0.004, [Math.cos(i * 2.2) * 0.055, Math.sin(i * 2.2) * 0.045, 0.085 + i * 0.013], i % 2 ? AMBER : FOAM, 1, LIT);
  return a;
}

function ring(): Carver {
  const a = new Carver(9223, 0);
  const segments = 48;
  const hoop = (radius: number, depth: number): Vec[] => Array.from({ length: segments + 1 }, (_, i) => [Math.cos((i / segments) * TAU) * radius, depth, Math.sin((i / segments) * TAU) * radius]);
  for (const depth of SIDES) a.sheet([hoop(0.97, depth * 0.003), hoop(1.015, depth * 0.003)], [0, -depth, 0], () => ({ color: 0x3fcbbd, code: GLOW_CODE }));
  return a;
}

export const SOUL_PIECES = { soul_urn: urn, soul_orb: orb, soul_ring: ring } satisfies Recipes;
