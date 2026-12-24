import { Carver } from "../../world/carver.ts";
import type { Vec } from "../../world/sculptor.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, PAINTED, SIDES, STEEL, TAU, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import type { Answer } from "../../world/register.ts";
import type { Recipes } from "../venue.ts";
import { BALANCE, BARREL, BAY, BLOCK, CLOCHE, COUNTER, CRATE, RACK, STOOL, VAULT, WHEEL } from "./sizes.ts";

const BRICKS = [0x936a57, 0xa17a64, 0x84604f, 0xae8870] as const;
const [MORTAR, STONE, MARBLE, VEIN] = [0x77594b, 0xc9b79a, 0xf1ede4, 0xcfcac2] as const;
const [PASTE, RIND, RIND_DARK, SPRUCE] = [0xf6e0a0, 0xb98f55, 0x8f6230, 0xc79c66] as const;
const [STRAW, SLATE, CHALK, LINEN] = [0xd8b75f, 0x2f3a3a, 0xf4f1e6, 0xe9ddc4] as const;
const ARCH_STEPS = 12;
const RIND_THICK = 0.014;

const rim = (radius: number, turn: number): readonly [number, number] => [Math.cos(turn) * radius, Math.sin(turn) * radius];

function sector(a: Carver, from: number, to: number, steps: number): void {
  const { radius, height } = WHEEL;
  const turns = Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);
  const [inner, outer] = [radius - RIND_THICK, radius].map((reach) => turns.map((turn) => rim(reach, turn)));
  a.plate([[0, 0], ...inner!], height - RIND_THICK * 2, [0, 0, RIND_THICK], PASTE);
  for (const z of [0, height - RIND_THICK]) a.plate([[0, 0], ...outer!], RIND_THICK, [0, 0, z], RIND);
  for (let i = 0; i < steps; i += 1) a.plate([inner![i]!, outer![i]!, outer![i + 1]!, inner![i + 1]!], height, [0, 0, 0], RIND);
}

function wheel(a: Carver, radius: number, height: number, bulge: number, sides = 18): void {
  a.lathe([[radius - 0.02, 0], [radius + bulge * 0.6, height * 0.2], [radius + bulge, height * 0.5], [radius + bulge * 0.6, height * 0.8], [radius - 0.02, height]], [0, 0, 0], WHITE, sides, { ...PAINTED, smooth: 50 });
}

export const MODELS = {
  brick_bay: () => {
    const a = new Carver(1201, 0.6);
    const { width, depth, pier, spring, rise, top } = BAY;
    const radius = (width - pier) / 2;
    const arch = Array.from({ length: ARCH_STEPS + 1 }, (_, i) => {
      const turn = Math.PI - (i / ARCH_STEPS) * Math.PI;
      return [Math.cos(turn) * radius, spring + Math.sin(turn) * rise] as const;
    });
    a.at([0, depth / 2, 0], [UP, 0, 0], () => {
      for (let i = 0; i < ARCH_STEPS; i += 1) {
        const [[x0, z0], [x1, z1]] = [arch[i]!, arch[i + 1]!];
        a.plate([[x0, z0], [x1, z1], [x1, top], [x0, top]], depth, [0, 0, 0], BRICKS[0]);
      }
      for (const side of SIDES) a.plate([[side * radius, spring], [(side * width) / 2, spring], [(side * width) / 2, top], [side * radius, top]], depth, [0, 0, 0], BRICKS[0]);
    });
    for (let i = 0; i < ARCH_STEPS + 1; i += 1) {
      const turn = Math.PI - (i / ARCH_STEPS) * Math.PI;
      a.box([0.17, depth + 0.05, 0.19], [Math.cos(turn) * (radius + 0.07), 0, spring + 0.1 + Math.sin(turn) * (rise - 0.02)], BRICKS[(i % 3) + 1]!, 0.012, { turn: [0, -turn, 0] });
    }
    return a;
  },
  brick_pier: () => {
    const a = new Carver(1202, 0.6);
    const { depth, pier, spring } = BAY;
    a.box([pier, depth, spring], [0, 0, spring / 2], MORTAR);
    a.box([pier + 0.08, depth + 0.08, 0.12], [0, 0, 0.06], STONE, 0.015);
    a.box([pier + 0.08, depth + 0.08, 0.09], [0, 0, spring - 0.045], STONE, 0.015);
    const courses = 14;
    const rise = (spring - 0.24) / courses;
    for (let row = 0; row < courses; row += 1) {
      const z = 0.13 + rise * (row + 0.5);
      const isLong = row % 2 === 0;
      for (const part of SIDES) {
        const wide = isLong === part < 0 ? 0.21 : 0.12;
        a.box([wide - 0.012, depth + 0.024, rise - 0.014], [part * (pier / 2 - wide / 2 + 0.008), 0, z], any(a, BRICKS), 0.008);
      }
    }
    return a;
  },
  vault_bay: () => {
    const a = new Carver(1203, 0.6);
    const steps = 9;
    const rows = Array.from({ length: steps + 1 }, (_, row): Vec[] => {
      const turn = (row / steps) * Math.PI;
      return [-0.5, -0.25, 0, 0.25, 0.5].map((x): Vec => [x * BAY.width, (Math.cos(turn) * VAULT.depth) / 2, VAULT.spring + Math.sin(turn) * VAULT.rise]);
    });
    a.sheet(rows, [0, 0, 20], () => ({ color: any(a, BRICKS) }), 20);
    for (let row = 1; row < steps; row += 1) {
      const turn = (row / steps) * Math.PI;
      a.box([0.14, 0.34, 0.05], [0, (Math.cos(turn) * (VAULT.depth - 0.06)) / 2, VAULT.spring + Math.sin(turn) * (VAULT.rise - 0.03)], BRICKS[3], 0.01, { turn: [turn - UP, 0, 0] });
    }
    return a;
  },
  ripening_rack: () => {
    const a = new Carver(1204, 0.5);
    const { width, depth, boards, thick } = RACK;
    for (const x of [-1, 0, 1]) for (const y of SIDES) a.box([0.055, 0.055, boards.at(-1)! + 0.05], [x * (width / 2 - 0.03), y * (depth / 2 - 0.03), (boards.at(-1)! + 0.05) / 2], WALNUT, 0.006);
    for (const z of boards) for (const y of [-1, 0, 1]) a.box([width, 0.145, thick], [0, y * 0.155, z - thick / 2], SPRUCE, 0.006);
    return a;
  },
  alpine_wheel: () => {
    const a = new Carver(1205, 0.12);
    a.good("cheese", () => {
      wheel(a, 0.2, 0.105, 0.006, 20);
      for (const z of [0.03, 0.075]) a.ring(0.204, 0.005, [0, 0, z], RIND_DARK, 20, 4);
      a.ring(0.13, 0.004, [0, 0, 0.105], RIND_DARK, 16, 4);
    });
    return a;
  },
  waxed_ball: () => {
    const a = new Carver(1206, 0.12);
    a.good("cheese", () => {
      a.ball(0.15, [0, 0, 0.115], WHITE, 3, { ...PAINTED, stretch: [1, 1, 0.77] });
      a.cylinder(0.055, 0.004, [0, 0, 0.228], CREAM, 0, 14);
      a.write("T3", 0.045, [0, 0, 0.234], IRON, [-UP, 0, 0], 0.004);
    });
    return a;
  },
  ash_log: () => {
    const a = new Carver(1207, 0.1);
    for (const [x, tone] of [[-0.09, 0x6f7272], [0.09, 0x7c7f7e]] as const) {
      a.at([x, 0.17, 0.07], [UP, 0, 0], () => {
        a.lathe([[0.062, 0], [0.072, 0.02], [0.066, 0.17], [0.072, 0.32], [0.062, 0.34]], [0, 0, 0], tone, 14, { smooth: 50 });
        a.cylinder(0.05, 0.004, [0, 0, 0.339], CREAM, 0, 14);
      });
    }
    a.box([0.34, 0.36, 0.012], [0, 0, 0.006], STRAW, 0.004);
    return a;
  },
  blue_drum: () => {
    const a = new Carver(1208, 0.1);
    a.good("cheese", () => {
      a.lathe([[0.105, 0], [0.12, 0.02], [0.12, 0.17], [0.105, 0.19]], [0, 0, 0], CREAM, 16, { smooth: 40 });
      for (let i = 0; i < 16; i += 1) {
        const turn = a.random() * TAU;
        a.at([0, 0, 0], [0, 0, turn], () => a.ball(0.008 + a.random() * 0.012, [0.1175, 0, 0.03 + a.random() * 0.13], any(a, [0x6d8fa8, 0x4f7388, 0x8aa6a4]), 1, { stretch: [0.3, 1, 1] }));
      }
      a.cylinder(0.075, 0.006, [0, 0, 0.187], 0x58806f, 0, 14);
    });
    return a;
  },
  cloth_drum: () => {
    const a = new Carver(1209, 0.12);
    a.good("cheese", () => {
      a.lathe([[0.145, 0], [0.165, 0.02], [0.165, 0.2], [0.145, 0.22]], [0, 0, 0], LINEN, 14, { smooth: 40 });
      for (const z of [0.045, 0.11, 0.175]) a.ring(0.167, 0.006, [0, 0, z], 0xb59b6e, 14, 4);
      for (const turn of [0, UP]) a.box([0.3, 0.014, 0.008], [0, 0, 0.222], 0xb59b6e, 0, { turn: [0, 0, turn] });
    });
    return a;
  },
  marble_counter: () => {
    const a = new Carver(1210, 0.5);
    const { width, depth, top } = COUNTER;
    a.box([width, depth, top - 0.07], [0, 0, (top - 0.07) / 2], WHITE, 0.01, PAINTED);
    a.box([width + 0.08, depth + 0.08, 0.07], [0, 0, top - 0.035], MARBLE, 0.018);
    a.box([width + 0.02, depth + 0.02, 0.1], [0, 0, 0.05], IRON);
    along(4, width, (x) => {
      a.box([0.54, 0.025, 0.62], [x, -depth / 2 - 0.004, 0.5], OAK, 0.01);
      a.box([0.46, 0.02, 0.54], [x, -depth / 2 - 0.016, 0.5], WHITE, 0.008, PAINTED);
    });
    for (let i = 0; i < 6; i += 1) a.tube([[-1.1 + i * 0.42, -0.24, top + 0.0005], [-0.98 + i * 0.42, 0.02, top + 0.0005], [-0.92 + i * 0.42, 0.25, top + 0.0005]], 0.0016, VEIN, 4);
    return a;
  },
  cutting_block: () => {
    const a = new Carver(1211, 0.2);
    a.cylinder(WHEEL.radius + 0.05, BLOCK, [0, 0, 0], OAK, 0.012, 28);
    a.cylinder(0.008, WHEEL.height + 0.3, [0, 0, 0.04], STEEL, 0, 8);
    a.ball(0.016, [0, 0, WHEEL.height + 0.35], BRASS, 1);
    return a;
  },
  great_wheel: () => {
    const a = new Carver(1212, 0.2);
    const cut = WHEEL.slices * WHEEL.sliceTurn;
    const whole = TAU - cut;
    for (let i = 0; i < 5; i += 1) sector(a, cut + (whole * i) / 5, cut + (whole * (i + 1)) / 5, 6);
    return a;
  },
  great_slice: () => {
    const a = new Carver(1213, 0.1);
    sector(a, 0, WHEEL.sliceTurn, 1);
    return a;
  },
  wire_bow: () => {
    const a = new Carver(1214, 0.1);
    const reach = WHEEL.radius + 0.045;
    a.box([reach, 0.02, 0.022], [reach / 2, 0, 0.215], STEEL, 0.005);
    a.box([0.018, 0.018, 0.22], [reach, 0, 0.11], STEEL, 0.004);
    a.cylinder(0.018, 0.04, [0, 0, 0.196], STEEL, 0.004, 10);
    a.box([reach, 0.004, 0.004], [reach / 2, 0, 0.002], IRON);
    a.cylinder(0.021, 0.12, [reach, 0, 0.225], WALNUT, 0.008, 10);
    return a;
  },
  balance_stand: () => {
    const a = new Carver(1215, 0.2);
    a.box([0.34, 0.2, 0.05], [0, 0, 0.025], WALNUT, 0.012);
    a.lathe([[0.045, 0.05], [0.02, 0.09], [0.014, 0.3], [0.022, 0.33], [0.012, 0.36], [0.012, BALANCE.pivot - 0.02], [0.02, BALANCE.pivot], [0, BALANCE.pivot + 0.035]], [0, 0.015, 0], BRASS, 12, { smooth: 60 });
    a.box([0.13, 0.008, 0.09], [0, 0.006, 0.26], CREAM, 0.003);
    a.box([0.004, 0.003, 0.05], [0, 0, 0.265], IRON);
    return a;
  },
  balance_beam: () => {
    const a = new Carver(1216, 0.1);
    const { arm } = BALANCE;
    a.tube([[-arm, 0, 0], [-arm * 0.6, 0, 0.03], [0, 0, 0.02], [arm * 0.6, 0, 0.03], [arm, 0, 0]], 0.012, BRASS, 7);
    a.box([0.006, 0.006, 0.28], [0, -0.008, -0.14], IRON);
    for (const side of SIDES) a.ball(0.016, [side * arm, 0, 0], BRASS, 1);
    a.cylinder(0.024, 0.02, [0, 0.01, 0.012], BRASS, 0.004, 10, { turn: [UP, 0, 0] });
    return a;
  },
  balance_pan: () => {
    const a = new Carver(1217, 0.1);
    const { hang, pan } = BALANCE;
    a.lathe([[0.02, -hang - 0.02], [pan * 0.8, -hang - 0.012], [pan, -hang + 0.012], [pan - 0.008, -hang + 0.014], [pan * 0.78, -hang - 0.004], [0, -hang - 0.006]], [0, 0, 0], BRASS, 20, { smooth: 50, isOpen: true });
    for (const turn of [0.5, 0.5 + TAU / 3, 0.5 + (2 * TAU) / 3]) a.tube([[0, 0, 0], [Math.cos(turn) * (pan - 0.004), Math.sin(turn) * (pan - 0.004), -hang + 0.012]], 0.0028, BRASS, 4);
    return a;
  },
  brass_weight: () => {
    const a = new Carver(1218, 0.1);
    a.lathe([[0.034, 0], [0.036, 0.004], [0.036, 0.05], [0.03, 0.056], [0.012, 0.06], [0.01, 0.068], [0.017, 0.078], [0.012, 0.09], [0, 0.092]], [0, 0, 0], BRASS, 14, { smooth: 50 });
    return a;
  },
  cloche_plate: () => {
    const a = new Carver(1219, 0.1);
    const { radius, plate } = CLOCHE;
    a.lathe([[radius * 0.5, 0], [radius + 0.03, plate - 0.008], [radius + 0.03, plate], [0, plate]], [0, 0, 0], 0x35506a, 20, { smooth: 40 });
    return a;
  },
  cheese_cubes: () => {
    const a = new Carver(1220, 0.06);
    for (let i = 0; i < 14; i += 1) {
      const [turn, away] = [i * 2.4, 0.028 * Math.sqrt(i)];
      a.box([0.03, 0.03, 0.03], [Math.cos(turn) * away, Math.sin(turn) * away, 0.015 + (i < 4 ? 0.03 : 0)], i % 3 ? PASTE : 0xf0b95a, 0.005, { turn: [0, 0, i * 0.7] });
    }
    return a;
  },
  cloche: () => {
    const a = new Carver(1221, 0.1);
    const { radius } = CLOCHE;
    a.lathe([[radius, 0], [radius + 0.004, 0.02], [radius * 0.96, 0.08], [radius * 0.7, 0.145], [0.03, 0.17], [0.012, 0.18], [0.022, 0.2], [0.018, 0.215], [0, 0.22]], [0, 0, 0], WHITE, 20, { smooth: 60, isOpen: true });
    a.ring(radius + 0.002, 0.005, [0, 0, 0.03], 0x3f6c96, 20, 4);
    a.ring(radius * 0.95, 0.003, [0, 0, 0.085], 0x3f6c96, 20, 4);
    return a;
  },
  desk_bell: () => {
    const a = new Carver(1222, 0.06);
    a.cylinder(0.055, 0.012, [0, 0, 0], WALNUT, 0.004, 16);
    a.lathe([[0.048, 0.014], [0.044, 0.034], [0.02, 0.05], [0, 0.053]], [0, 0, 0], BRASS, 16, { smooth: 60 });
    a.cylinder(0.007, 0.014, [0, 0, 0.052], STEEL, 0.002, 8);
    return a;
  },
  hanging_cheeses: () => {
    const a = new Carver(1224, 0.2);
    a.cylinder(0.018, 1.7, [-0.85, 0, -0.16], IRON, 0, 8, { turn: [0, UP, 0] });
    for (const side of SIDES) a.box([0.02, 0.02, 0.16], [side * 0.7, 0, -0.08], IRON);
    along(6, 1.6, (x, i) => {
      const drop = [0.1, 0.18, 0.08, 0.2, 0.12, 0.16][i]!;
      a.box([0.006, 0.006, drop + 0.04], [x, 0, -0.17 - drop / 2], 0xc9b48a);
      a.at([x, 0, -0.19 - drop], [0, 0, i], () => {
        a.ball(0.034, [0, 0, -0.03], 0xd89a3c, 2);
        a.ball(0.075, [0, 0, -0.13], any(a, [0xd89a3c, 0xe0ab4e, 0xc98a34]), 2, { stretch: [1, 1, 1.25] });
        for (const turn of [0, 1.05, 2.1]) a.ring(0.082, 0.004, [0, 0, -0.13], 0xc9b48a, 14, 4, [UP, 0, turn]);
      });
    });
    return a;
  },
  cellar_lantern: () => {
    const a = new Carver(1225, 0);
    a.box([0.01, 0.01, 0.34], [0, 0, -0.17], IRON);
    a.cylinder(0.09, 0.02, [0, 0, -0.36], IRON, 0.006, 12);
    a.lathe([[0.055, -0.54], [0.07, -0.47], [0.055, -0.37]], [0, 0, 0], 0xffd48a, 12, { smooth: 60, glow: true });
    for (let i = 0; i < 6; i += 1) a.box([0.008, 0.008, 0.2], [Math.cos((i * TAU) / 6) * 0.08, Math.sin((i * TAU) / 6) * 0.08, -0.46], IRON);
    a.cylinder(0.085, 0.018, [0, 0, -0.57], IRON, 0.006, 12);
    return a;
  },
  order_slate: () => {
    const a = new Carver(1226, 0.1);
    a.box([1.3, 0.03, 0.86], [0, 0, 0], WALNUT, 0.008);
    a.box([1.2, 0.012, 0.76], [0, -0.014, 0], SLATE);
    a.write("CARE", 0.085, [0, -0.024, 0.24], CHALK, [0, 0, 0], 0.006);
    a.write("NOT SPEED", 0.085, [0, -0.024, 0.1], CHALK, [0, 0, 0], 0.006);
    const chalk = (path: readonly Vec[]) => a.tube(path, 0.006, CHALK, 4);
    chalk([[0, -0.024, -0.3], [0, -0.024, -0.06]]);
    chalk([[-0.24, -0.024, -0.1], [0.24, -0.024, -0.1]]);
    for (const side of SIDES) chalk([[side * 0.33, -0.024, -0.22], [side * 0.24, -0.024, -0.1], [side * 0.15, -0.024, -0.22], [side * 0.33, -0.024, -0.22]]);
    chalk([[-0.1, -0.024, -0.3], [0.1, -0.024, -0.3]]);
    return a;
  },
  milk_can: () => {
    const a = new Carver(1227, 0.3);
    a.lathe([[0.15, 0], [0.16, 0.02], [0.16, 0.4], [0.09, 0.52], [0.09, 0.58], [0.115, 0.6], [0.115, 0.64], [0, 0.66]], [0, 0, 0], STEEL, 16, { smooth: 40 });
    for (const side of SIDES) a.tube([[side * 0.1, 0, 0.5], [side * 0.18, 0, 0.5], [side * 0.18, 0, 0.4], [side * 0.155, 0, 0.38]], 0.011, STEEL, 6);
    return a;
  },
  straw_crate: () => {
    const a = new Carver(1228, 0.3);
    const { width, depth, height } = CRATE;
    for (const z of [0.05, 0.16, 0.27]) for (const side of SIDES) {
      a.box([width, 0.018, 0.085], [0, side * (depth / 2 - 0.009), z], SPRUCE, 0.004);
      a.box([0.018, depth - 0.036, 0.085], [side * (width / 2 - 0.009), 0, z], SPRUCE, 0.004);
    }
    a.box([width - 0.036, depth - 0.036, 0.02], [0, 0, 0.02], SPRUCE);
    a.box([width - 0.05, depth - 0.05, 0.05], [0, 0, height - 0.045], STRAW, 0.02);
    for (let i = 0; i < 12; i += 1) a.box([0.16, 0.008, 0.008], [(a.random() - 0.5) * (width - 0.2), (a.random() - 0.5) * (depth - 0.14), height - 0.018], any(a, [STRAW, 0xe6cb7c, 0xbf9b45]), 0, { turn: [0, 0.1, a.random() * 3] });
    return a;
  },
  tasting_barrel: () => {
    const a = new Carver(1229, 0.4);
    const { radius, top } = BARREL;
    turned(a, [[radius * 0.8, 0], [radius * 0.95, top * 0.25], [radius, top * 0.5], [radius * 0.95, top * 0.75], [radius * 0.8, top - 0.04]], [0, 0, 0], OAK, 18);
    for (const [z, reach] of [[0.1, 0.87], [0.27, 0.97], [0.5, 0.98], [0.66, 0.9]] as const) a.cylinder(radius * reach + 0.006, 0.035, [0, 0, z], IRON, 0, 18);
    a.cylinder(radius + 0.05, 0.04, [0, 0, top - 0.04], WALNUT, 0.012, 22);
    return a;
  },
  milk_stool: () => {
    const a = new Carver(1230, 0.3);
    a.cylinder(0.17, 0.045, [0, 0, STOOL - 0.045], OAK, 0.014, 16);
    for (let i = 0; i < 3; i += 1) {
      const [x, y] = rim(1, 0.5 + (i * TAU) / 3);
      a.tube([[x * 0.1, y * 0.1, STOOL - 0.04], [x * 0.17, y * 0.17, 0]], 0.018, WALNUT, 7);
    }
    return a;
  },
  grape_plate: () => {
    const a = new Carver(1231, 0.08);
    a.cylinder(0.13, 0.014, [0, 0, 0], SLATE, 0.004, 18);
    for (let i = 0; i < 13; i += 1) a.ball(0.016, [0.045 + Math.cos(i * 2.4) * 0.012 * Math.sqrt(i), 0.02 + Math.sin(i * 2.4) * 0.012 * Math.sqrt(i), 0.03 + (i < 4 ? 0.02 : 0)], 0x5c3a63, 1);
    a.plate([[0, 0], [0.09, 0.02], [0.08, 0.055]], 0.035, [-0.09, -0.06, 0.014], PASTE, 0.003);
    a.plate([[0, 0], [0.08, -0.01], [0.085, 0.03]], 0.03, [-0.1, 0.02, 0.014], CREAM, 0.003);
    return a;
  },
} satisfies Recipes;

export const ANSWERS = {
  brick_bay: "built in",
  brick_pier: "built in",
  vault_bay: "out of reach",
  ripening_rack: "built in",
  alpine_wheel: "use",
  waxed_ball: "owes take",
  ash_log: "owes take",
  blue_drum: "owes take",
  cloth_drum: "owes take",
  marble_counter: "built in",
  cutting_block: "built in",
  great_wheel: "use",
  great_slice: "use",
  wire_bow: "use",
  balance_stand: "built in",
  balance_beam: "use",
  balance_pan: "use",
  brass_weight: "owes take",
  cloche_plate: "built in",
  cheese_cubes: "owes take",
  cloche: "use",
  desk_bell: "use",
  hanging_cheeses: "out of reach",
  cellar_lantern: "out of reach",
  order_slate: "built in",
  milk_can: "owes take",
  straw_crate: "built in",
  tasting_barrel: "built in",
  milk_stool: "use",
  grape_plate: "owes take",
} satisfies Readonly<Record<keyof typeof MODELS, Answer>>;
