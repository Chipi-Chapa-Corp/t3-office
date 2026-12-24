import { Carver } from "../carver.ts";
import type { Skin } from "../mesh.ts";
import { GLOW_CODE, LACQUER_CODE, mix, type Vec } from "../sculptor.ts";
import { LIT, TAU, UP } from "../shopJoinery.ts";
import { type BodyPlan, DARK, type End, follow, mirror, type Rail, RUBBER, spot } from "../vehicles/bodyPlan.ts";
import { WINDOW_TINT } from "../vehicles/cabin.ts";
import { Coachwork } from "../vehicles/coachwork.ts";
import { LENS, STOP, TURN, wipers } from "../vehicles/trim.ts";
import { inscribe } from "./joinery.ts";

const STAINLESS: Skin = { color: 0xa4abb3, code: LACQUER_CODE };
const PLASTIC: Skin = { color: 0x4b525c };
const REVERSE: Skin = { color: 0xe6e4dc };
const FLUX: Skin = { color: 0x7fe6ff, code: GLOW_CODE };
const LEATHER = 0x3a3f49;
const LINING: Skin = { color: 0x4a505b };
const ALLOY = 0x9aa2ab;
const SPOKE: Skin = { color: ALLOY, code: LACQUER_CODE };
const SPOKE_SHADE: Skin = { color: 0x5d646e };
const COIL = 0x8d5a34;

const LENGTH = 4.22;
const HALF = 0.93;
const DOOR = { front: 0.56, rear: -0.5, low: 0.27 } as const;
const HINGE = { side: 0.17, up: 1.136 } as const;
const CANT = { side: 0.565, up: 1.1 } as const;
const ROOF_REAR = -0.62;
const SWUNG = -1.42;
const BAND_AT = 0.44;
const AXLES = [
  { at: 1.22, radius: 0.3 },
  { at: -1.19, radius: 0.325 },
] as const;
const TRACK = 0.8;
const BEZEL = [-0.82, -0.77, -0.6, 0, 0.6, 0.77, 0.82] as const;

const RAILS: readonly Rail[] = [
  { at: 0, side: 0.05, front: 0.05, rear: 0.05 },
  { at: 0.12, side: 0.006, front: 0.01, rear: 0.01 },
  { at: 0.55, side: 0, front: 0, rear: 0 },
  { at: 0.92, side: 0.02, front: 0.024, rear: 0.018 },
  { at: 1, side: 0.062, front: 0.085, rear: 0.065 },
];

const PLAN: BodyPlan = {
  length: LENGTH,
  half: HALF,
  nose: { depth: 0.24, square: 5 },
  tail: { depth: 0.16, square: 6 },
  waist: [[-2.11, 0.965], [-1.2, 1], [0.9, 1], [2.11, 0.94]],
  deck: [[-2.11, 0.83], [-1.7, 0.862], [-1.1, 0.86], [0, 0.825], [0.75, 0.825], [1.3, 0.765], [2.11, 0.635]],
  sill: [[-2.11, 0.29], [-1.55, 0.24], [1.55, 0.21], [2.11, 0.27]],
  rails: RAILS,
  crown: 0,
  hasFlatDeck: true,
  arches: AXLES.map(({ at, radius }) => ({ at, radius: radius + 0.04, up: radius, skirt: Infinity })),
  skinAt: (rail) => (rail < 0.12 ? PLASTIC : STAINLESS),
  cabin: {
    foot: { front: 0.86, rear: -1.62, half: 0.76, halfRear: 0.74, bow: { depth: 0.14, square: 5 }, stern: { depth: 0.1, square: 6 } },
    top: { front: -0.02, rear: ROOF_REAR, half: CANT.side, halfRear: CANT.side, bow: { depth: 0.06, square: 5 }, stern: { depth: 0.04, square: 6 } },
    cant: [[-0.7, CANT.up], [0, CANT.up]],
    windscreen: 0.86,
  },
  doorways: { at: [(DOOR.front + DOOR.rear) / 2], half: (DOOR.front - DOOR.rear) / 2 },
};

const belt = (ahead: number): number => follow(PLAN.deck, ahead);

function doorLeaf(a: Carver, body: Coachwork, side: 1 | -1): void {
  const edges: readonly (readonly [front: number, at: (ahead: number) => Vec, toInside: readonly [number, number]])[] = [
    [DOOR.front, (ahead) => body.flank(ahead, DOOR.low, 0.002), [0.05, -0.01]],
    ...RAILS.slice(2).map(({ at }) => [DOOR.front, (ahead: number) => body.flank(ahead, mix(follow(PLAN.sill, ahead), belt(ahead), at) - 0.002, 0.002), [0.07, 0]] as const),
    [DOOR.front + 0.04, (ahead) => spot(ahead, 0.775, belt(ahead) + 0.016), [0.04, 0.005]],
    [-0.13, (ahead) => spot(ahead, CANT.side, CANT.up), [0.03, 0.035]],
    [-0.13, (ahead) => spot(ahead, HINGE.side, HINGE.up), [0, 0.035]],
  ];
  const shares = [0, 0.09, 0.93, 1];
  const outer = edges.map(([front, at]) => shares.map((share): Vec => {
    const [x, y, z] = at(mix(front, DOOR.rear, share));
    return [x * side, y, z];
  }));
  const inner = outer.map((row, i) => row.map(([x, y, z], k): Vec => [x - side * edges[i]![2][0], y + (k === 0 ? 0.02 : k === 3 ? -0.02 : 0), z - edges[i]![2][1]]));
  const glazed = edges.length - 3;
  const isPane = (row: number, column: number) => row === glazed && column === 1;
  a.sheet(outer, body.inside, (row, column) => (isPane(row, column) ? WINDOW_TINT : row === glazed ? DARK : STAINLESS));
  if (side < 0) a.box([0.03, 0.96, 0.46], [side * (edges[1]![1](0)[0] - 0.08), 0.03, 0.54], LINING.color);
  else {
    a.sheet(inner.map((row) => row.toReversed()), [2 * side, 0, 0.7], (row, column) => (isPane(row, column) ? WINDOW_TINT : LINING));
    const rim = (grid: readonly (readonly Vec[])[]) => [...grid[0]!, ...grid.slice(1).map((row) => row.at(-1)!), ...grid.at(-1)!.slice(0, -1).toReversed(), ...grid.slice(0, -1).toReversed().map((row) => row[0]!)];
    a.sheet([rim(outer), rim(inner)], body.inside, () => DARK);
    a.box([0.035, 0.66, 0.07], [edges[1]![1](0)[0] - 0.085, 0.02, 0.62], LEATHER, 0.015);
  }
  const outside = ([x, y, z]: Vec): Vec => [x * side, y, z];
  a.tube([-0.46, 0, 0.52].map((ahead) => outside(body.flank(ahead, BAND_AT, 0.008))), 0.016, FLUX.color, 4, LIT);
  for (const ahead of [-0.2, 0.26]) a.box([0.034, 0.05, 0.07], outside(body.flank(ahead, BAND_AT, 0.004)), PLASTIC.color);
  a.tube([outside(spot(0.5, 0.79, 0.845)), outside(spot(0.5, 0.9, 0.9))], 0.016, DARK.color, 5);
  a.box([0.17, 0.07, 0.1], outside(spot(0.5, 0.955, 0.915)), DARK.color, 0.025);
}

function hood(a: Carver, body: Coachwork): void {
  const steps = [-1, -0.94, -0.82, -0.6, 0, 0.6, 0.82, 0.94, 1];
  const rows = [0, 0.05, 0.94, 1].map((v) => steps.map((t) => body.screenPoint(t * PLAN.cabin.windscreen, v)));
  a.mirrored(() => {
    a.sheet(rows, body.inside, (row, column) => (row === 1 && column > 0 && column < steps.length - 2 ? WINDOW_TINT : DARK), 60);
    const [foot, head] = [body.screenPoint(PLAN.cabin.windscreen, 0), body.screenPoint(PLAN.cabin.windscreen, 1)];
    a.tube([[foot[0] + 0.012, foot[1], foot[2] - 0.01], [mix(foot[0], head[0], 0.5) + 0.012, mix(foot[1], head[1], 0.5), mix(foot[2], head[2], 0.5)], [head[0], head[1], head[2]]], 0.024, STAINLESS.color, 5, { code: STAINLESS.code });
  });
}

function roof(a: Carver): void {
  const front = -0.06;
  a.mirrored(() => {
    a.box([HINGE.side * 2 - 0.012, front - ROOF_REAR, 0.045], spot((front + ROOF_REAR) / 2, 0, HINGE.up - 0.02), STAINLESS.color, 0.012, { code: STAINLESS.code });
    a.box([CANT.side * 2 - 0.02, 0.09, 0.05], spot(front - 0.03, 0, CANT.up + 0.002), STAINLESS.color, 0.02, { code: STAINLESS.code });
    a.sheet(
      [
        [spot(DOOR.rear, 0.17, HINGE.up), spot(ROOF_REAR, 0.17, HINGE.up - 0.004)],
        [spot(DOOR.rear, CANT.side, CANT.up), spot(ROOF_REAR, CANT.side, CANT.up - 0.004)],
        [spot(DOOR.rear, 0.775, belt(DOOR.rear) + 0.016), spot(ROOF_REAR, 0.77, belt(ROOF_REAR) + 0.016)],
      ],
      [0, 0, 0.8],
      () => STAINLESS,
    );
  });
}

function sails(a: Carver): void {
  const heel = -1.5;
  const [top, tail] = [CANT.up - 0.004, belt(heel) + 0.03];
  const low = (ahead: number) => spot(ahead, 0.77, belt(ahead) + 0.01);
  const high = (ahead: number) => spot(ahead, mix(CANT.side, 0.72, (ROOF_REAR - ahead) / (ROOF_REAR - heel)), mix(top, tail, (ROOF_REAR - ahead) / (ROOF_REAR - heel)));
  const inward = ([x, y, z]: Vec): Vec => [x - 0.09, y, z + 0.004];
  const ats = [ROOF_REAR, -0.7, -1.12, heel];
  const between = (ahead: number, v: number): Vec => {
    const [foot, head] = [low(ahead), high(ahead)];
    return [mix(foot[0], head[0], v), foot[1], mix(foot[2], head[2], v)];
  };
  a.mirrored(() => {
    a.sheet([0, 0.18, 0.84, 1].map((v) => ats.map((ahead) => between(ahead, v))), [0, 1, 0.8], (row, column) => (row === 1 && column === 1 ? WINDOW_TINT : STAINLESS));
    a.sheet([ats.map(high), ats.map((ahead) => inward(high(ahead))), ats.map((ahead) => { const [x, y, z] = inward(high(ahead)); return [x, y, z - 0.07] as const; })], [0, 1, 0.5], () => STAINLESS);
    const pane = [ROOF_REAR, heel].map((ahead) => high(ahead));
    a.sheet([pane.map(([x, y, z]): Vec => [x - 0.08, y, z - 0.055]), pane.map(([, y, z]): Vec => [0, y, z - 0.055])], [0, 1, 0], () => DARK);
    for (let i = 0; i < 5; i += 1) {
      const ahead = ROOF_REAR - 0.1 - i * 0.165;
      const [side, y, up] = high(ahead);
      a.box([(side - 0.095) * 2, 0.155, 0.018], [0, y, up - 0.012], RUBBER.color, 0, { turn: [0.1, 0, 0] });
    }
    a.box([1.44, 0.1, 0.05], spot(heel - 0.03, 0, belt(heel) + 0.012), STAINLESS.color, 0.012, { code: STAINLESS.code });
  });
}

function wheel(a: Carver, { at, radius }: (typeof AXLES)[number]): void {
  const width = 0.105;
  const rim = radius * 0.7;
  const sides = 12;
  const rings: readonly (readonly [radius: number, proud: number, sunk: number])[] = [
    [radius * 0.97, -width, -width],
    [radius, width * 0.6, width * 0.6],
    [radius * 0.94, width, width],
    [rim * 1.02, width * 0.94, width * 0.94],
    [rim * 0.9, width * 0.76, width * 0.35],
    [rim * 0.34, width * 0.9, width * 0.6],
    [0.0001, width, width],
  ];
  const rows = rings.map(([r, proud, sunk]) =>
    Array.from({ length: sides + 1 }, (_, i): Vec => {
      const angle = (i / sides) * TAU;
      return [i % 2 ? sunk : proud, Math.cos(angle) * r, Math.sin(angle) * r];
    }),
  );
  a.at(spot(at, TRACK, radius), [0, 0, 0], () => {
    a.sheet(rows.slice(0, 4), [0, 0, 0], () => RUBBER, 100);
    a.sheet(rows.slice(3), [0, 0, 0], (row, column) => (row === 1 && column % 2 ? SPOKE_SHADE : SPOKE), 60);
  });
}

function cockpit(a: Carver): void {
  a.box([1.62, 1.3, 0.04], spot(0.03, 0, 0.26), LINING.color);
  a.box([0.26, 1.2, 0.24], spot(0, 0, 0.38), LEATHER);
  a.box([1.72, 0.04, 0.56], spot(DOOR.rear - 0.035, 0, 0.54), LINING.color);
  a.box([1.16, 0.04, 0.24], spot(DOOR.rear - 0.035, 0, 0.94), LINING.color);
  a.box([1.44, 0.26, 0.17], spot(0.62, 0, 0.71), LEATHER, 0.05);
  a.box([1.72, 0.04, 0.54], spot(DOOR.front + 0.035, 0, 0.53), DARK.color);
  a.mirrored(() => {
    a.box([0.5, 0.52, 0.16], spot(-0.12, 0.42, 0.38), LEATHER, 0.055);
    a.box([0.46, 0.14, 0.56], spot(-0.41, 0.42, 0.68), LEATHER, 0.055, { turn: [-0.24, 0, 0] });
  });
  a.at(spot(0.36, 0.42, 0.74), [-1.1, 0, 0], () => {
    a.ring(0.165, 0.014, [0, 0, 0], DARK.color, 14, 4);
    for (const turn of [0, Math.PI, UP * 3]) a.box([0.15, 0.03, 0.012], [Math.cos(turn) * 0.085, Math.sin(turn) * 0.085, 0], PLASTIC.color, 0, { turn: [0, 0, turn] });
    a.tube([[0, 0, 0], [0, 0, -0.24]], 0.022, DARK.color, 6);
  });
  a.at(spot(0.5, 0.06, 0.84), [-0.35, 0, 0], () => {
    a.box([0.32, 0.09, 0.17], [0, 0, 0], ALLOY);
    for (const [i, color] of [0xff4a35, 0x52e06a, 0xffb02e].entries()) {
      a.box([0.29, 0.012, 0.044], [0, 0.047, 0.054 - i * 0.054], DARK.color);
      for (const [x, wide] of [[-0.07, 0.11], [0.06, 0.09]] as const) a.box([wide, 0.006, 0.022], [x, 0.056, 0.054 - i * 0.054], color, 0, LIT);
    }
  });
  a.at(spot(-0.535, 0, 0.82), [0, 0, 0], () => {
    a.box([0.26, 0.09, 0.3], [0, -0.02, 0], ALLOY);
    a.box([0.2, 0.01, 0.24], [0, -0.067, 0], DARK.color);
    for (const turn of [0, TAU / 3, -TAU / 3]) {
      const tip: Vec = [Math.sin(turn + Math.PI) * 0.085, -0.082, Math.cos(turn + Math.PI) * 0.085];
      a.tube([[0, -0.082, 0], tip], 0.011, 0xfff0b8, 5, LIT);
      a.box([0.03, 0.02, 0.03], tip, 0xd8dde2);
    }
  });
}

function front(a: Carver, body: Coachwork): void {
  pane(a, body, "nose", BEZEL, [0.475, 0.597], 0.01, DARK);
  a.mirrored(() => {
    for (const [from, to] of [[0.41, 0.58], [0.61, 0.78]] as const) {
      pane(a, body, "nose", [from, to], [0.486, 0.586], 0.018, LENS);
    }
    for (const up of [0.505, 0.535, 0.565]) pane(a, body, "nose", [-0.36, 0.36], [up - 0.006, up + 0.006], 0.016, PLASTIC);
  });
  body.band("nose", 0.3, 0.45, 0.04, 0.26, PLASTIC);
  a.mirrored(() => pane(a, body, "nose", [0.56, 0.65, 0.74], [0.355, 0.4], 0.046, TURN));
  a.at(body.face("nose", 0, 0.535, 0.026), [0, 0, 0], () => inscribe(a, "DMC", 0.052, [0, 0, 0], { color: 0xe3e7eb }, 0.01));
  const lid = ([[0.9, 0.8], [1.5, 0.79], [1.95, 0.76], [1.97, 0.4]] as const).map(([ahead, share]): Vec => spot(ahead, body.flank(ahead, belt(ahead))[0] * share, body.deckAt(ahead, share) + 0.003));
  body.seam([...lid, ...lid.toReversed().map(mirror)]);
}

function rear(a: Carver, body: Coachwork): void {
  pane(a, body, "tail", BEZEL, [0.585, 0.785], 0.01, DARK);
  a.mirrored(() => {
    for (const [i, from] of [0.38, 0.525, 0.67].entries()) {
      for (const up of [0.605, 0.69]) pane(a, body, "tail", [from, from + 0.125], [up, up + 0.075], 0.022, i === 2 ? STOP : i === 1 ? (up > 0.65 ? TURN : STOP) : REVERSE);
    }
  });
  body.band("tail", 0.3, 0.56, 0.05, 0.3, PLASTIC);
  a.at(body.face("tail", 0, 0.685, 0.03), [0, 0, Math.PI], () => {
    a.box([0.36, 0.02, 0.165], [0, 0, 0], 0xf6f3ea, 0.008);
    a.quad(0.3, 0.016, [0, -0.0135, 0.058], 0xd9581e);
    inscribe(a, "OUTATIME", 0.046, [0, -0.0135, -0.014], { color: 0x2b4384 }, 0.0085);
  });
}

function conversion(a: Carver, body: Coachwork): void {
  const deck = 0.862;
  a.mirrored(() => {
    a.plate([[1.6, deck], [2.0, deck - 0.004], [2.13, 1.13], [1.9, 1.17]], 0.34, [0.27, 0, 0], PLASTIC.color, 0.02, { turn: [UP, 0, UP] });
    a.at(spot(-2.068, 0.44, 1.0), [-0.452, 0, 0], () => {
      a.box([0.27, 0.02, 0.21], [0, 0, 0], DARK.color);
      for (const z of [-0.07, 0, 0.07]) a.box([0.27, 0.03, 0.018], [0, 0.012, z], ALLOY, 0, { turn: [0.5, 0, 0] });
    });
    a.box([0.3, 0.24, 0.02], spot(-1.79, 0.44, 1.057), ALLOY, 0, { turn: [0.8, 0, 0] });
    for (const [i, side] of [0.36, 0.5].entries()) a.tube([spot(-1.66, side, 0.95), spot(-1.55, side + 0.01, 1.0 - i * 0.012), spot(-1.42, side + 0.02, 0.965), spot(-1.36, side + 0.02, 0.9)], 0.018, i === 1 ? COIL : RUBBER.color, 5);
    body.strip(-2.0, -1.63, () => 0.62, 0.016, FLUX, 3);
    body.strip(-0.8, -0.54, () => BAND_AT, 0.016, FLUX, 1);
    body.strip(0.6, 0.82, () => BAND_AT, 0.016, FLUX, 1);
    body.strip(1.6, 1.86, () => 0.52, 0.016, FLUX, 2);
    for (const ahead of [-0.74, 0.76]) a.box([0.034, 0.05, 0.07], body.flank(ahead, BAND_AT, 0.004), PLASTIC.color);
  });
  a.lathe([[0.088, 0], [0.088, 0.1], [0.108, 0.112], [0.108, 0.185], [0.05, 0.215], [0.05, 0.24], [0.0001, 0.245]], spot(-1.82, 0, deck + 0.04), 0xdcdad2, 12, { smooth: 40, isOpen: true });
  a.lathe([[0.092, 0], [0.092, 0.035]], spot(-1.82, 0, deck + 0.075), 0xc2542c, 12, { isOpen: true });
  a.box([0.3, 0.26, 0.03], spot(-1.82, 0, deck + 0.026), PLASTIC.color);
}

function pane(a: Carver, body: Coachwork, end: End, sides: readonly number[], [low, high]: readonly [number, number], out: number, skin: Skin): void {
  a.sheet([low, high].map((up) => sides.map((side) => body.face(end, side, up, out))), body.inside, () => skin);
}

export function delorean(): Carver {
  const a = new Carver(881, 0);
  a.at([0, 0, 0], [0, 0, Math.PI], () => {
    const body = new Coachwork(a, PLAN, false);
    body.build();
    hood(a, body);
    roof(a);
    sails(a);
    cockpit(a);
    front(a, body);
    wipers(body, a);
    rear(a, body);
    conversion(a, body);
    a.mirrored(() => {
      for (const axle of AXLES) wheel(a, axle);
    });
    a.at(spot(0, HINGE.side, HINGE.up), [0, SWUNG, 0], () => a.at([-HINGE.side, 0, -HINGE.up], [0, 0, 0], () => doorLeaf(a, body, 1)));
    doorLeaf(a, body, -1);
  });
  return a;
}

