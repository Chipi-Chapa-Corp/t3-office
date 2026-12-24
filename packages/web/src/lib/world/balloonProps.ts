import { Carver } from "./carver.ts";
import { PAINT } from "./paints.ts";
import { LAMP_CODES, type Vec } from "./sculptor.ts";

const { cream, navy, ink, amber, orange, oak, walnut, sand, red, lemon, stone } = PAINT;
const TAU = Math.PI * 2;
const SIDES = [-1, 1] as const;
const GORES = [cream, orange, cream, navy] as const;
const ENVELOPE = [[0.62, 3.4], [1.5, 4.5], [2.85, 6.1], [3.85, 7.8], [4.2, 9.2], [3.95, 10.6], [3.05, 11.9], [1.6, 12.8], [0.05, 13.1]] as const;
const MIDDLE: Vec = [0, 0, 9];

export const BASKET = { half: 0.95, floor: 0.1, rim: 1.08, burner: 2.5 } as const;

function basket(): Carver {
  const a = new Carver(64);
  const { half, floor, rim, burner } = BASKET;
  a.box([half * 2, half * 2, floor], [0, 0, floor / 2], walnut);
  for (let side = 0; side < 4; side += 1) {
    a.at([0, 0, 0], [0, 0, (side * TAU) / 4], () => {
      a.box([half * 2, 0.07, rim - floor], [0, half - 0.035, (rim + floor) / 2], oak);
      for (let band = 0; band < 3; band += 1) a.box([half * 2 + 0.03, 0.1, 0.07], [0, half - 0.035, 0.3 + band * 0.27], sand);
      a.box([half * 2 + 0.06, 0.15, 0.1], [0, half - 0.035, rim], walnut, 0.03);
      a.tube([[half - 0.05, half - 0.05, rim], [0.42, 0.42, burner - 0.2], [0.44, 0.44, 3.45]], 0.022, ink, 4);
      a.box([0.9, 0.05, 0.05], [0, 0.42, burner - 0.2], ink);
      a.ball(0.15, [-0.45, half + 0.13, 0.62], stone, 1, { stretch: [1, 0.8, 1.4] });
    });
  }
  a.cylinder(0.17, 0.34, [0, 0, burner - 0.34], ink, 0.03, 10);
  a.ring(0.2, 0.03, [0, 0, burner], amber, 10, 5);
  a.tube([[0.2, 0, burner - 0.2], [0.24, 0, 1.8]], 0.007, red, 4);
  a.ball(0.032, [0.24, 0, 1.78], red, 1);
  return a;
}

function canopy(): Carver {
  const a = new Carver(65, 0);
  const count = GORES.length * 4;
  const edge = (gore: number) => ENVELOPE.map(([r, z]): Vec => [Math.cos((gore / count) * TAU) * r, Math.sin((gore / count) * TAU) * r, z]);
  for (let gore = 0; gore < count; gore += 1) a.skin(edge(gore), edge(gore + 1), MIDDLE, GORES[gore % GORES.length]!, { code: LAMP_CODES.parked });
  return a;
}

function flame(): Carver {
  const a = new Carver(66, 0);
  a.lathe([[0.07, 0], [0.22, 0.35], [0.15, 0.85], [0, 1.6]], [0, 0, 0], amber, 7, { glow: true });
  for (let tongue = 0; tongue < 3; tongue += 1) a.lathe([[0.04, 0], [0.1, 0.3], [0, 0.85]], [Math.cos((tongue / 3) * TAU) * 0.15, Math.sin((tongue / 3) * TAU) * 0.15, 0], tongue ? lemon : orange, 5, { glow: true });
  return a;
}

function rope(): Carver {
  const a = new Carver(67, 0);
  a.cylinder(0.025, 1, [0, 0, 0], sand, 0, 5);
  return a;
}

function mooring(): Carver {
  const a = new Carver(68);
  for (let plank = 0; plank < 7; plank += 1) a.box([0.32, 2.3, 0.06], [(plank - 3) * 0.33, 0, 0.03], plank % 2 ? oak : sand);
  a.ring(0.16, 0.03, [0, 0, 0.07], ink, 10, 5);
  a.at([-1.75, 1.75, 0], [0, 0, TAU / 8], () => {
    for (const s of SIDES) a.box([0.5, 0.06, 0.62], [0, s * 0.34, 0.31], navy, 0.02);
    a.cylinder(0.2, 0.62, [0, 0.31, 0.42], sand, 0, 10, { turn: [TAU / 4, 0, 0] });
    a.tube([[0, 0.37, 0.42], [0, 0.46, 0.42], [0, 0.46, 0.7], [0, 0.6, 0.7]], 0.025, amber, 5);
  });
  return a;
}

export const BALLOON_PROPS: Record<string, () => Carver> = {
  balloon_basket: basket,
  balloon_canopy: canopy,
  balloon_flame: flame,
  balloon_rope: rope,
  balloon_mooring: mooring,
};
