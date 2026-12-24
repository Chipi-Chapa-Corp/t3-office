import type { Look } from "@t3-office/protocol";
import { type Vec, blend } from "../world/sculptor.ts";
import { type Body, KNEE_DROP, SIDES, type Side, ankleBind, legBind, steps, torsoBind, turns } from "./anatomy.ts";
import { type Form, type Sheet, collapse, rigid, smooth } from "./form.ts";
import { hemOf, makeSkirt } from "./tops.ts";

type Paint = Omit<Sheet, "rings">;

const SOCK = 0xf4f1ea;
const FOLD = 0.006;

interface Trousers {
  readonly end: number;
  readonly thigh: number;
  readonly shin: number;
  readonly crumple: number;
}

const TROUSERS = {
  jeans: { end: 0.728, thigh: 0.0075, shin: 0.0135, crumple: 0.0032 },
  chinos: { end: 0.716, thigh: 0.006, shin: 0.0095, crumple: 0.0022 },
  shorts: { end: 0.33, thigh: 0.0135, shin: 0.0135, crumple: 0.001 },
} as const satisfies Partial<Record<Look["bottom"], Trousers>>;

function makePelvis(form: Form, body: Body, ease: number, paint: Paint): void {
  const rows = [0.742, 0.756, 0.79, 0.83, 0.87, 0.91, 0.945, 0.96].map((height) => turns(28).map((turn) => body.torso(height, ease - 0.045 * smooth(0.81, 0.745, height), turn)));
  form.sheet({ ...paint, bind: torsoBind, rings: [collapse(rows[0]!), ...rows] });
}

function trouserEase({ end, thigh, shin, crumple }: Trousers, drop: number, turn: number): number {
  const knee = Math.exp(-(((drop - 0.35) / 0.05) ** 2)) * Math.sin(drop * 150 + Math.cos(turn) * 1.5);
  const ankle = Math.exp(-(((drop - end + 0.055) / 0.045) ** 2)) * (0.7 + Math.sin(drop * 170 + Math.sin(turn) * 1.8));
  const isLong = end > KNEE_DROP ? 1 : 0;
  const width = drop < KNEE_DROP ? thigh : thigh + (shin - thigh) * Math.min(1, (drop - KNEE_DROP) / 0.2);
  return width + crumple * (knee * 0.6 + ankle) * isLong;
}

function makeLegs(form: Form, body: Body, cut: Trousers, paint: Paint): void {
  const drops = [-0.062, -0.05, -0.032, -0.01, 0.02, 0.06, ...(cut.end > KNEE_DROP ? [...steps(0.11, 0.3, 4), ...steps(0.325, 0.45, 7), ...steps(0.49, cut.end, 8)] : steps(0.1, cut.end, 6))];
  const columns = turns(18);
  for (const side of SIDES) {
    const rows = drops.map((drop) => columns.map((turn) => body.leg(side, drop, trouserEase(cut, drop, turn), turn)));
    const inside = [0.001, 0.03].map((up) => columns.map((turn) => body.leg(side, cut.end - up, trouserEase(cut, cut.end, turn) - FOLD, turn)));
    form.sheet({ ...paint, bind: legBind(side), rings: [collapse(rows[0]!), ...rows, ...inside] });
  }
}

function seam(form: Form, body: Body, cut: Trousers, side: Side, color: number): void {
  const turn = (side * Math.PI) / 2;
  const drops = steps(0.02, cut.end - 0.008, 14);
  form.tube(
    drops.map((drop) => body.leg(side, drop, trouserEase(cut, drop, turn), turn)),
    drops.map(() => 0.0032),
    5,
    { color, bind: legBind(side) },
    0.6,
    drops.map((): Vec => [side, 0, 0]),
  );
}

function hem(form: Form, body: Body, cut: Trousers, tall: number, thick: number, color: number): void {
  for (const side of SIDES) {
    const rows = ([[tall, thick - 0.004], [tall - 0.002, thick], [0.001, thick], [-0.002, thick - 0.004], [0.004, -FOLD]] as const).map(([up, ease]) =>
      turns(18).map((turn) => body.leg(side, cut.end - up, trouserEase(cut, cut.end, turn) + ease, turn)),
    );
    form.sheet({ color, bind: legBind(side), rings: rows });
  }
}

function bareLegs(form: Form, body: Body, from: number, socks: number, tuck = 0): void {
  for (const side of SIDES) {
    const drops = [...steps(from, 0.31, 3), ...steps(0.335, 0.45, 6), ...steps(0.49, socks + 0.03, 5)].filter((drop) => drop >= from);
    const rows = drops.map((drop) => turns(16).map((turn) => body.leg(side, drop, -tuck * smooth(0.24, 0.06, drop), turn)));
    form.sheet({ color: body.look.skin, fabric: "skin", bind: legBind(side), rings: rows });
    const sock = ([[socks + 0.008, 0.001], [socks, 0.0035], [socks + 0.012, 0.004], [0.72, 0.0032], [0.755, 0.003]] as const).map(([drop, ease]) => turns(16).map((turn) => body.leg(side, drop, ease, turn)));
    form.sheet({ color: SOCK, bind: (point) => (point[1] < 0.14 ? ankleBind(side)(point) : legBind(side)(point)), rings: sock });
  }
}

export function makeBottom(form: Form, body: Body): void {
  const { bottomColor, bottom, top } = body.look;
  if (top === "dress") {
    makePelvis(form, body, 0, { color: blend(body.look.topColor, 0, 0.35), bind: rigid("body") });
    bareLegs(form, body, -0.03, 0.62, 0.026);
    return;
  }
  if (bottom === "skirt") {
    makePelvis(form, body, 0, { color: blend(bottomColor, 0, 0.35), bind: rigid("body") });
    bareLegs(form, body, -0.03, 0.62, 0.026);
    makeSkirt(form, body, { color: bottomColor, accent: 1, bind: rigid("body") }, 0.53, 0.062, 0.955, hemOf(top) - 0.012, 0.0035);
    return;
  }
  const cut = TROUSERS[bottom];
  const paint: Paint = { color: bottomColor, fabric: bottom === "jeans" ? "denim" : "cloth", accent: 1, bind: rigid("body") };
  makePelvis(form, body, 0.002, paint);
  makeLegs(form, body, cut, paint);
  if (bottom === "shorts") {
    hem(form, body, cut, 0.02, 0.0025, blend(bottomColor, 0x10131c, 0.08));
    bareLegs(form, body, 0.28, 0.64);
    return;
  }
  bareLegs(form, body, 0.68, 0.69);
  if (bottom === "jeans") {
    hem(form, body, cut, 0.036, 0.0035, blend(bottomColor, 0xdfe6ee, 0.38));
    for (const side of SIDES) seam(form, body, cut, side, blend(bottomColor, 0x10131c, 0.22));
  }
}
