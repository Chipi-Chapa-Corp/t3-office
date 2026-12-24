import { GLAZING } from "./facadeShader.ts";
import { BLANK, type Finish, type Masonry } from "./masonry.ts";
import type { Building } from "./plan.ts";
import { seeded } from "./random.ts";
import { SLATES, TILES } from "./roofs.ts";
import { STOREY, TRIM } from "./site.ts";

type Tier = readonly [halfWidth: number, halfDepth: number, y: number];

const EAVE = 0.3;
const CHIMNEY = 0x9b6a56;
const STEPS = 5;

export function loft(m: Masonry, z: number, tiers: readonly Tier[], along: Finish, across = along): void {
  m.within(0, 0, z, 0, () => {
    for (let i = 1; i < tiers.length; i += 1) {
      const [[a, c, low], [b, d, high]] = [tiers[i - 1]!, tiers[i]!];
      for (const side of [-1, 1]) {
        m.quad([-side * a, low, side * c], [side * a, low, side * c], [side * b, high, side * d], [-side * b, high, side * d], along.kind, along.color, along.plan);
        m.quad([side * a, low, side * c], [side * a, low, -side * c], [side * b, high, -side * d], [side * b, high, side * d], across.kind, across.color, across.plan);
      }
    }
  });
}

function stepped(m: Masonry, { kind, w, color, wall }: Building, eaves: number, h: number): void {
  for (let i = 0; i < STEPS; i += 1) {
    const [y, wide, tall] = [eaves + (i * h) / STEPS, w * (1 - i / (STEPS + 0.4)), h / STEPS + 0.35];
    if (kind === "horizon") m.upright(-wide / 2, wide / 2, y, y + tall, 0.02, { kind: wall, color, plan: BLANK });
    else m.box(0, y, -0.2, wide, tall, 0.44, color, wall, "plain");
  }
}

function dormers(m: Masonry, w: number, y: number, roof: Finish): void {
  const count = Math.floor(w / 2.6);
  for (let i = 0; i < count; i += 1) {
    m.within(((i + 0.5) / count - 0.5) * w, y, -1.5, 0, () => {
      m.walls(-0.6, 0.6, -0.6, 0.9, 0, 1.4, { kind: "pane", color: TRIM, plan: [1.8, GLAZING.sash, 0.9, i / count] }, { kind: "plain", color: TRIM }, roof);
      loft(m, 0.1, [[0.75, 0.95, 1.4], [0, 0.95, 2]], { kind: "plain", color: TRIM }, roof);
    });
  }
}

export function raiseBackdrop(m: Masonry, b: Building): void {
  const rnd = seeded(b.seed);
  const { w, d, floors, color, roof: form } = b;
  const eaves = floors * STOREY;
  const blank: Finish = { kind: b.wall, color, plan: BLANK };
  const front: Finish = { kind: b.wall, color, plan: [1.7 + rnd() * 0.4, STOREY, 0, rnd()] };
  const covers = form === "mansard" || rnd() < 0.3 ? SLATES : TILES;
  const roof: Finish = { kind: "slate", color: covers[Math.floor(rnd() * covers.length)]!, plan: [1, 1, 0, rnd()] };
  const [half, deep] = [w / 2, d / 2];
  const isClose = b.kind === "backdrop";
  const shape = rnd();
  m.walls(-half, half, -d, 0, 0, eaves, front, blank, front);
  if (isClose) m.box(0, eaves - 0.2, -deep, w, 0.3, d + 0.5, TRIM);
  let ridge = eaves + d * 0.52;
  if (form === "mansard") {
    ridge = eaves + 3.6;
    loft(m, -deep, [[half, deep, eaves], [half - 0.8, deep - 0.9, eaves + 2.5], [half - 2.2, 0, ridge]], roof);
    if (isClose) dormers(m, w, eaves + 0.3, roof);
  } else if (form === "step" || shape < 0.3) {
    ridge = eaves + w * 0.56;
    loft(m, -deep, [[half + EAVE, deep, eaves], [0, deep, ridge]], blank, roof);
    if (form === "step") stepped(m, b, eaves, ridge - eaves);
    m.upright(-0.45, 0.45, eaves + 1, eaves + 2.4, 0.04, { kind: "pane", color: TRIM, plan: [1.8, GLAZING.sash, 0.9, rnd()] });
  } else {
    const isHipped = shape > 0.72;
    loft(m, -deep, [[half, deep + EAVE, eaves], [isHipped ? half - deep * 0.7 : half, 0, ridge]], roof, isHipped ? roof : blank);
    if (isClose && rnd() < 0.6) dormers(m, w, eaves + 0.5, roof);
  }
  for (const side of isClose && rnd() < 0.5 ? [-1, 1] : [1]) m.box(side * (half - 0.7), eaves, -d * 0.62, 0.7, ridge - eaves + 0.6 + rnd(), 1.1 + rnd() * 0.8, CHIMNEY, "brick");
}
