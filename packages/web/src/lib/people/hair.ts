import type { Look } from "@t3-office/protocol";
import { type Vec, blend, mix } from "../world/sculptor.ts";
import { type Body, NECK_BASE, SIDES, steps, torsoBind, turns } from "./anatomy.ts";
import { CROWN, headPoint } from "./face.ts";
import { type Bind, type Form, type Ring, type Sheet, collapse, profile, rigid, smooth, trace, tubeRings } from "./form.ts";
import { tuckUnderHat } from "./hat.ts";
import { type Hat, pressUnder } from "./hats.ts";
import { pressUnderHeadphones } from "./headphones.ts";
import { reachBehind } from "./tailor.ts";

type Knot = readonly [turn: number, height: number, lift: number];
type Lock = readonly [path: readonly Knot[], width: number];
type Paint = Omit<Sheet, "rings">;

const HEAD = rigid("head");
const DEGREE = Math.PI / 180;

const TOUSLED_LINE = profile([[0, 0.212], [35, 0.206], [58, 0.172], [72, 0.118], [84, 0.112], [96, 0.146], [118, 0.14], [132, 0.066], [180, 0.04]]);
const NEAT_LINE = profile([[0, 0.207], [30, 0.205], [52, 0.186], [66, 0.146], [76, 0.104], [88, 0.112], [100, 0.146], [120, 0.128], [138, 0.052], [180, 0.034]]);

const BACK_LOW: readonly Lock[] = [
  ...([[-172, 0.004], [-150, 0.01], [150, 0.012], [172, -0.002], [-133, 0.026], [133, 0.024]] as const).map(
    ([turn, drop]): Lock => [[[turn * 0.82, 0.15, 0.02], [turn * 0.94, 0.1, 0.024], [turn, 0.056, 0.02], [turn + 3, 0.018 + drop, 0.02]], 0.034],
  ),
];
const BACK_HIGH: readonly Lock[] = [
  ...([[-158, 0], [-122, 0.02], [182, -0.008], [158, 0.006], [124, 0.018]] as const).map(
    ([turn, drop]): Lock => [[[turn * 0.8, 0.236, 0.016], [turn * 0.92, 0.196, 0.026], [turn, 0.142, 0.031], [turn + 5, 0.088 + drop, 0.03]], 0.038],
  ),
];
const TEMPLES: readonly Lock[] = [
  [[[-46, 0.236, 0.016], [-68, 0.206, 0.026], [-80, 0.16, 0.024], [-80, 0.1, 0.012]], 0.03],
  [[[-60, 0.238, 0.018], [-92, 0.212, 0.028], [-108, 0.172, 0.03], [-114, 0.122, 0.028]], 0.034],
  [[[66, 0.236, 0.016], [74, 0.206, 0.026], [80, 0.16, 0.024], [78, 0.098, 0.012]], 0.03],
  [[[70, 0.238, 0.018], [92, 0.212, 0.028], [106, 0.172, 0.03], [114, 0.124, 0.028]], 0.034],
];
const FRINGE: readonly Lock[] = [
  [[[-60, 0.246, 0.018], [-54, 0.224, 0.03], [-56, 0.192, 0.028], [-66, 0.142, 0.018]], 0.028],
  [[[-70, 0.248, 0.02], [-44, 0.23, 0.034], [-38, 0.2, 0.032], [-47, 0.158, 0.02]], 0.031],
  [[[-90, 0.249, 0.022], [-34, 0.234, 0.038], [-19, 0.206, 0.036], [-24, 0.168, 0.022]], 0.033],
  [[[-100, 0.249, 0.022], [-20, 0.236, 0.041], [2, 0.208, 0.04], [7, 0.17, 0.026]], 0.035],
  [[[-110, 0.249, 0.022], [-4, 0.237, 0.042], [24, 0.208, 0.041], [34, 0.162, 0.026]], 0.036],
  [[[-130, 0.248, 0.022], [20, 0.238, 0.04], [46, 0.206, 0.038], [60, 0.148, 0.022]], 0.035],
];
const TOP: readonly Lock[] = [
  [[[-150, 0.244, 0.018], [150, 0.249, 0.034], [100, 0.24, 0.04], [84, 0.2, 0.036]], 0.036],
  [[[160, 0.236, 0.02], [-150, 0.248, 0.034], [-104, 0.24, 0.038], [-88, 0.202, 0.034]], 0.036],
  [[[20, 0.249, 0.018], [150, 0.247, 0.034], [172, 0.226, 0.038], [178, 0.18, 0.036]], 0.036],
  [[[-160, 0.236, 0.016], [-170, 0.25, 0.03], [120, 0.252, 0.044], [90, 0.246, 0.046]], 0.026],
];
const QUIFF: readonly Lock[] = ([-42, -25, -8, 9, 26, 43] as const).map((turn, i): Lock => [
  [[turn * 1.15, 0.198, 0.008], [turn * 0.95, 0.222, 0.03 + (i % 2) * 0.004], [turn * 0.8 + 6, 0.244, 0.034], [turn + 150, 0.247, 0.02]],
  0.026,
]);
const SWEPT: readonly Lock[] = [
  [[[-52, 0.226, 0.012], [-30, 0.238, 0.034], [14, 0.226, 0.038], [58, 0.176, 0.024]], 0.036],
  [[[-56, 0.232, 0.012], [-20, 0.246, 0.038], [40, 0.234, 0.04], [76, 0.18, 0.026]], 0.037],
  [[[-64, 0.238, 0.012], [20, 0.251, 0.038], [76, 0.236, 0.038], [100, 0.176, 0.028]], 0.037],
  [[[-84, 0.24, 0.012], [120, 0.25, 0.034], [120, 0.23, 0.036], [130, 0.166, 0.028]], 0.037],
  [[[-120, 0.24, 0.012], [170, 0.246, 0.03], [158, 0.22, 0.034], [160, 0.15, 0.028]], 0.037],
  [[[-54, 0.23, 0.012], [-66, 0.216, 0.02], [-78, 0.18, 0.018], [-82, 0.12, 0.01]], 0.03],
  [[[-66, 0.236, 0.012], [-90, 0.216, 0.022], [-108, 0.18, 0.024], [-118, 0.13, 0.018]], 0.034],
  [[[-100, 0.24, 0.012], [-128, 0.222, 0.024], [-146, 0.18, 0.028], [-154, 0.12, 0.022]], 0.036],
];
const CURTAINS: readonly Lock[] = SIDES.flatMap((side): Lock[] => [
  [[[side * 4, 0.244, 0.012], [side * 22, 0.232, 0.03], [side * 46, 0.196, 0.03], [side * 64, 0.13, 0.022]], 0.03],
  [[[side * 8, 0.249, 0.014], [side * 44, 0.238, 0.032], [side * 66, 0.2, 0.032], [side * 76, 0.11, 0.024]], 0.034],
]);
const STRAIGHT_FRINGE: readonly Lock[] = ([-50, -31, -11, 9, 29, 48] as const).map((turn, i): Lock => [
  [[turn * 1.3, 0.247, 0.016], [turn * 1.1, 0.232, 0.032], [turn, 0.2, 0.031], [turn, 0.156 + (i % 2) * 0.004, 0.02]],
  0.03,
]);

class Barber {
  constructor(
    readonly form: Form,
    readonly body: Body,
    readonly paint: Paint & { readonly color: number },
  ) {}

  cap(line: (turn: number) => number[], lift: number, color = this.paint.color): void {
    const columns = turns(32, -Math.PI, Math.PI);
    const rows = ([[0, 0], [0, 0.6], [0.12, 0.9], [0.35, 1], [0.6, 1], [0.8, 1], [0.92, 1], [0.975, 1], [1, 1]] as const).map(([up, share]) =>
      columns.map((turn) => {
        const low = line(Math.abs(turn) / DEGREE)[0]!;
        return headPoint(turn, mix(low, CROWN, up), lift * share).point;
      }),
    );
    this.form.sheet({ ...this.paint, color, rings: [...rows, collapse(rows.at(-1)!)] });
  }

  locks(locks: readonly Lock[]): void {
    locks.forEach(([knots, width], order) => {
      const path = profile(knots.map((knot, i) => [i / (knots.length - 1), ...knot]));
      const hits = steps(0, 1, 7).map((t) => {
        const [turn, height, lift] = path(t) as [number, number, number];
        return headPoint(turn * DEGREE, height, lift);
      });
      const shade = blend(this.paint.color, order % 3 === 0 ? 0xffffff : 0x000000, order % 3 === 0 ? 0.05 : 0.035 * (order % 3));
      this.form.tube(
        hits.map(({ point }) => point),
        hits.map((_, i) => width * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.18 + (i / 7) * 0.62))) * (1 - (i / 7) ** 4 * 0.93)),
        6,
        { ...this.paint, color: shade },
        0.5,
        hits.map(({ out }) => out),
      );
    });
  }

  cloud(center: Vec, radius: Vec, curls: number, depth: number, rings: number, sides: number): void {
    this.form.ball(center, radius, rings, sides, this.paint, ([x, y, z]) => {
      const turn = Math.atan2(x, z);
      const row = Math.acos(Math.max(-1, Math.min(1, y))) * curls * 0.32;
      const bump = Math.cos(row * Math.PI * 2) * Math.cos(turn * Math.round(curls * Math.max(0.35, Math.sqrt(1 - y * y))) + Math.floor(row + 0.5) * Math.PI);
      return 1 + depth * bump;
    });
  }

  mane(end: number, fullness: number): void {
    const { body } = this;
    const opening = 66 * DEGREE;
    const outer = turns(21, opening, Math.PI * 2 - opening);
    const inner = [...outer].reverse().slice(2, -2);
    const rows = [CROWN, 0.246, 0.236, 0.216, 0.186, 0.15, 0.11, 0.07, 0.03, -0.01, ...steps(-0.045, end, Math.max(1, Math.round((-0.045 - end) / 0.035)))]
      .filter((height) => height >= end)
      .map((height, i, all): Ring => {
        const isEnd = i >= all.length - 2;
        const tip = i === all.length - 1 ? 0.55 : 1;
        const fall = smooth(0.02, -0.075, height);
        const behind = reachBehind(body, NECK_BASE + height);
        const thick = mix(0.022, 0.013, smooth(-0.05, end - 0.02, height)) * tip;
        const wide = mix(0.118, 0.098, smooth(-0.05, end - 0.02, height)) * (isEnd ? 0.94 * mix(1, tip, 0.3) : 1);
        const place = (turn: number, isOuter: boolean): Vec => {
          const near = headPoint(turn, Math.max(0.078, height), isOuter ? fullness : fullness * 0.35).point;
          const across = (turn - Math.PI) / (Math.PI - opening);
          const bulge = Math.sqrt(Math.max(0, 1 - across * across));
          const far: Vec = [-Math.sin((across * Math.PI) / 2) * wide, 0, -(behind + 0.004 + thick) - (isOuter ? 1 : -1) * thick * bulge];
          const ragged = isEnd ? 0.012 * Math.sin(across * 7.3 + 0.6) * Math.sin(across * 3.1) : 0;
          return [mix(near[0], far[0], fall), (isOuter && height > 0.2 ? near[1] : NECK_BASE + height) + ragged, mix(near[2], far[2], fall)];
        };
        return [...outer.map((turn) => place(turn, true)), ...inner.map((turn) => place(turn, false))];
      });
    const { color } = this.paint;
    const bind = ([, height]: Vec): Bind => ["head", "spine", smooth(NECK_BASE - 0.02, NECK_BASE - 0.12, height)];
    this.form.sheet({
      ...this.paint,
      bind,
      color: (ring, column) => blend(color, 0, 0.05 * Math.max(0, Math.cos(column * 2.1)) + 0.1 * (ring / rows.length) ** 2),
      rings: [collapse(rows[0]!), ...rows, collapse(rows.at(-1)!)],
    });
  }

  tail(path: readonly Vec[], radii: readonly number[], bind: Paint["bind"]): void {
    this.form.tube(path, radii, 10, { ...this.paint, bind });
  }

  braid(path: readonly Vec[], radius: number, bind: Paint["bind"]): void {
    const samples = steps(0, 1, 26).map(trace(path));
    const { color } = this.paint;
    const rings = tubeRings(samples, samples.map((_, i) => radius * (1 - 0.35 * (i / 26)) * (0.8 + 0.28 * Math.abs(Math.sin(i * 0.94)))), 8, 0.78);
    this.form.sheet({ ...this.paint, bind, rings, color: (ring) => blend(color, 0, 0.16 * (1 - Math.abs(Math.sin((ring - 1) * 0.94)))) });
  }
}

function pullBack(barber: Barber): void {
  barber.cap(NEAT_LINE, 0.0125);
  barber.locks([
    ...SIDES.flatMap((side): Lock[] => [
      [[[side * 10, 0.206, 0.004], [side * 30, 0.236, 0.014], [side * 120, 0.238, 0.016], [side * 172, 0.196, 0.012]], 0.036],
      [[[side * 44, 0.186, 0.004], [side * 70, 0.206, 0.013], [side * 120, 0.206, 0.015], [side * 172, 0.18, 0.012]], 0.036],
      [[[side * 72, 0.128, 0.003], [side * 100, 0.16, 0.012], [side * 135, 0.168, 0.014], [side * 174, 0.168, 0.012]], 0.034],
    ]),
  ]);
}

function wrapHijab(form: Form, body: Body): void {
  const { look } = body;
  const cloth: Omit<Sheet, "rings"> & { readonly color: number } = { color: look.topAccent, fabric: "cloth", bind: HEAD };
  const [middle, wide, tall] = [0.1, 0.083, 0.099];
  const openingAt = (height: number) => wide * Math.sqrt(Math.max(0, 1 - ((height - middle) / tall) ** 2));
  const turnAt = (across: number, height: number) => Math.asin(across / headPoint(Math.PI / 2, height, 0).point[0]);
  const rows = [CROWN, 0.244, 0.228, 0.212, middle + tall, 0.194, 0.18, 0.15, 0.115, 0.08, 0.045, 0.018, 0.001, -0.02].map((height) => {
    const open = turnAt(openingAt(height), Math.max(0.05, height));
    return turns(33, open, Math.PI * 2 - open - 1e-4).map((turn): Vec => {
      const { point } = headPoint(turn, Math.max(0.05, height), 0.017);
      return [point[0], height > 0.2 ? point[1] : NECK_BASE + height, point[2]];
    });
  });
  form.sheet({ ...cloth, rings: [collapse(rows[0]!), ...rows], isOpen: true });
  const frame = turns(33, 0, Math.PI * 2 * (33 / 32)).map((turn): Vec => {
    const height = middle - Math.cos(turn) * tall;
    const { point } = headPoint(turnAt(Math.sin(turn) * wide * 0.99, Math.max(0.05, height)), Math.max(0.05, height), 0.0125);
    return [point[0], NECK_BASE + height, point[2]];
  });
  form.tube(frame, frame.map(() => 0.0095), 8, { ...cloth, color: blend(cloth.color, 0, 0.05) });
  const folds = (turn: number, strength: number) => strength * Math.sin(turn * 5 + 0.8) * Math.max(0, 0.4 + 0.6 * Math.cos(turn));
  const drape = ([[1.2, 0.034], [1.225, 0.036], [1.262, 0.036], [1.3, 0.036], [1.33, 0.034]] as const).map(([height, ease], i) =>
    turns(36).map((turn) => body.torso(height + (0.072 * Math.sin(turn) ** 4 - 0.028 * Math.max(0, Math.cos(turn))) * (1 - i / 4), ease + folds(turn, 0.004), turn)),
  );
  const neck = ([[1.352, 0.088], [1.38, 0.082], [1.41, 0.086], [1.43, 0.084]] as const).map(([height, r]) =>
    turns(36).map((turn): Vec => [Math.sin(turn) * r, height, Math.cos(turn) * r * 1.04 - 0.004 + folds(turn, 0.004)]),
  );
  const under = turns(36).map((turn) => body.torso(1.21 + 0.072 * Math.sin(turn) ** 4 - 0.028 * Math.max(0, Math.cos(turn)), 0.02, turn));
  form.sheet({ ...cloth, bind: torsoBind, rings: [under, ...drape, ...neck, collapse(neck.at(-1)!)] });
}

const STYLES: Readonly<Record<Look["hair"], (barber: Barber) => void>> = {
  tousled(barber) {
    barber.cap(TOUSLED_LINE, 0.011);
    barber.locks([...BACK_LOW, ...BACK_HIGH, ...TEMPLES, ...FRINGE, ...TOP]);
  },
  crop(barber) {
    barber.cap(NEAT_LINE, 0.0065);
    barber.cap(profile([[0, 0.212], [45, 0.206], [70, 0.196], [110, 0.192], [180, 0.176]]), 0.021);
    barber.locks(QUIFF);
  },
  buzz(barber) {
    barber.cap(NEAT_LINE, 0.0042, blend(barber.paint.color, barber.body.look.skin, 0.22));
  },
  bald() {},
  sidePart(barber) {
    barber.cap(NEAT_LINE, 0.011);
    barber.locks([...SWEPT, ...BACK_LOW]);
  },
  bob(barber) {
    barber.cap(NEAT_LINE, 0.011);
    barber.mane(-0.015, 0.03);
    barber.locks(STRAIGHT_FRINGE);
  },
  long(barber) {
    barber.cap(NEAT_LINE, 0.011);
    barber.mane(-0.33, 0.026);
    barber.locks(CURTAINS);
  },
  ponytail(barber) {
    pullBack(barber);
    const behind = (height: number, gap: number): Vec => [0, height, -Math.max(0.15, reachBehind(barber.body, height) + gap)];
    const root = NECK_BASE + 0.185;
    barber.form.tube([[0, root, -0.112], [0, root + 0.002, -0.138]], [0.024, 0.024], 12, { color: barber.body.look.topAccent, bind: HEAD });
    barber.tail(
      [[0, root, -0.118], [0, root + 0.016, -0.156], [0, root - 0.03, -0.196], [0, root - 0.1, -0.2], behind(1.4, 0.06), behind(1.31, 0.045), behind(1.22, 0.035)],
      [0.017, 0.027, 0.036, 0.038, 0.033, 0.023, 0.005],
      ([, height]) => ["head", "spine", 0.75 * smooth(1.42, 1.24, height)],
    );
  },
  bun(barber) {
    pullBack(barber);
    const center: Vec = [0, NECK_BASE + 0.252, -0.072];
    barber.form.ball(center, [0.05, 0.045, 0.05], 10, 20, barber.paint, ([x, y, z]) => 1 + 0.06 * Math.sin(Math.atan2(x, z) * 3 + y * 6));
    barber.form.ball([0, center[1] - 0.026, -0.064], [0.036, 0.013, 0.036], 5, 14, { color: barber.body.look.topAccent, bind: HEAD });
  },
  curly(barber) {
    barber.cap(NEAT_LINE, 0.012);
    barber.cloud([0, NECK_BASE + 0.182, -0.026], [0.146, 0.106, 0.134], 11, 0.1, 22, 44);
    barber.cloud([0, NECK_BASE + 0.108, -0.066], [0.122, 0.096, 0.082], 9, 0.1, 14, 32);
  },
  afro(barber) {
    barber.cap(NEAT_LINE, 0.012);
    barber.cloud([0, NECK_BASE + 0.187, -0.052], [0.192, 0.15, 0.168], 20, 0.028, 26, 52);
  },
  braids(barber) {
    pullBack(barber);
    const { body } = barber;
    for (const side of SIDES) {
      const chest = (height: number, x: number): Vec => {
        const reach = body.torso(height, 0.045, Math.asin(x / 0.19))[2];
        return [side * x, height, reach];
      };
      const path: Vec[] = [[side * 0.108, NECK_BASE + 0.066, -0.042], [side * 0.126, NECK_BASE + 0.01, -0.024], [side * 0.118, 1.352, 0.04], chest(1.27, 0.108), chest(1.18, 0.104), chest(1.08, 0.1)];
      barber.braid(path, 0.021, ([, height]) => ["head", "spine", smooth(1.4, 1.3, height)]);
      const tie = path.at(-1)!;
      barber.form.ball([tie[0], tie[1] + 0.014, tie[2]], [0.0155, 0.008, 0.0145], 5, 10, { color: body.look.topAccent, bind: rigid("spine") });
      barber.tail([[tie[0], tie[1] + 0.008, tie[2]], [tie[0], tie[1] - 0.02, tie[2]], [tie[0], tie[1] - 0.05, tie[2] - 0.004]], [0.009, 0.015, 0.003], rigid("spine"));
    }
  },
  hijab: ({ form, body }) => wrapHijab(form, body),
};

export function makeHair(form: Form, body: Body, hat: Hat | "borrowed" | null): void {
  const cut = () => STYLES[body.look.hair](new Barber(form, body, { color: body.look.hairColor, fabric: "hair", bind: HEAD }));
  if (hat) form.shaped(hat === "borrowed" ? tuckUnderHat(body) : pressUnder(hat), cut);
  else if (body.look.headphones !== "none") form.shaped(pressUnderHeadphones, cut);
  else cut();
}
