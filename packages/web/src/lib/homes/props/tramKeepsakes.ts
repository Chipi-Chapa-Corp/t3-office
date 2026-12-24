import type { Carver } from "../../world/carver.ts";
import { along, any, BRASS, CREAM, IRON, LIT, OAK, PAINTED, SIDES, STEEL, turned, UP, WALNUT, WHITE } from "../../world/shopJoinery.ts";
import { made, type Recipes } from "./common.ts";
import { DISPLAY } from "./sizes.ts";

const GREEN = 0x2f5d46;
const NAVY = 0x24324f;
const SKIN = 0xd9a37c;
const TICKETS = [0xe9c46a, 0xe8a0a0, 0x9fc5b0, 0xb4c7e0, 0xf2e6cc] as const;
const LAYER = 0.0025;

type Paint = (layer: number, w: number, h: number, x: number, z: number, color: number) => void;

function tramSeenFromTheSide(paint: Paint, x: number, z: number, w: number): void {
  paint(2, w, w * 0.2, x, z, GREEN);
  paint(2, w, w * 0.18, x, z + w * 0.19, CREAM);
  along(5, w * 0.92, (dx) => paint(3, w * 0.13, w * 0.11, x + dx, z + w * 0.19, 0x3a4a5a));
  for (const s of SIDES) paint(2, w * 0.14, w * 0.07, x + s * w * 0.28, z - w * 0.13, IRON);
}

function man(paint: Paint, x: number, z: number, hair: number): void {
  paint(2, 0.036, 0.05, x, z, NAVY);
  paint(2, 0.02, 0.02, x, z + 0.035, SKIN);
  paint(3, 0.026, 0.009, x, z + 0.048, hair);
}

function besideHisTram(paint: Paint): void {
  paint(0, 0.26, 0.1, 0, 0.045, 0xb9d3dc);
  paint(0, 0.26, 0.09, 0, -0.05, 0x9aa38c);
  tramSeenFromTheSide(paint, 0.02, -0.015, 0.17);
  man(paint, -0.1, -0.055, NAVY);
}

const SCENES: readonly ((paint: Paint) => void)[] = [
  besideHisTram,
  (paint) => {
    paint(0, 0.26, 0.19, 0, 0, 0x7f93a8);
    paint(1, 0.26, 0.06, 0, -0.065, 0xf4f6f8);
    tramSeenFromTheSide(paint, -0.03, -0.01, 0.15);
    for (let i = 0; i < 11; i += 1) paint(4, 0.008, 0.008, -0.11 + ((i * 7) % 11) * 0.022, 0.08 - ((i * 5) % 9) * 0.016, WHITE);
  },
  (paint) => {
    paint(0, 0.26, 0.19, 0, 0, 0xd9b98c);
    for (let i = 0; i < 5; i += 1) man(paint, -0.09 + i * 0.045, -0.035 + (i % 2) * 0.012, i === 3 ? 0xc9a053 : NAVY);
    paint(4, 0.26, 0.03, 0, -0.08, 0x8a6a4a);
  },
  (paint) => {
    besideHisTram(paint);
    man(paint, -0.056, -0.057, 0xe4e2de);
    paint(3, 0.04, 0.02, -0.056, -0.078, NAVY);
  },
];

function photo(a: Carver, scene: (paint: Paint) => void): void {
  a.box([0.34, 0.02, 0.27], [0, -0.01, 0], WALNUT, 0.005);
  a.box([0.31, 0.004, 0.24], [0, -0.021, 0], CREAM);
  scene((layer, w, h, x, z, color) => a.quad(w, h, [x, -0.026 - layer * LAYER, z], color));
}

function ticketBoard(a: Carver): void {
  a.box([0.66, 0.02, 0.54], [0, -0.01, 0], WALNUT, 0.006);
  a.box([0.61, 0.006, 0.49], [0, -0.022, 0], 0xc09a68);
  for (let i = 0; i < 30; i += 1) {
    const [x, z] = [-0.25 + (i % 6) * 0.1 + (a.random() - 0.5) * 0.024, 0.18 - Math.floor(i / 6) * 0.09 + (a.random() - 0.5) * 0.018];
    a.at([x, -0.028 - (i % 3) * LAYER, z], [0, (a.random() - 0.5) * 0.4, 0], () => {
      a.quad(0.082, 0.046, [0, 0, 0], any(a, TICKETS));
      a.quad(0.05, 0.006, [-0.008, -LAYER, 0.01], 0x4a4d55);
      a.quad(0.011, 0.011, [0.026, -LAYER, -0.01], 0x6a4a30);
      a.ball(0.005, [0, -0.003, 0.018], i % 4 ? BRASS : 0xb0322c, 1);
    });
  }
}

function freshTicket(a: Carver): void {
  a.box([0.15, 0.003, 0.08], [0, 0, 0], 0xf0c04c);
  a.quad(0.1, 0.012, [-0.012, -0.004, 0.016], 0x4a4d55);
  a.quad(0.018, 0.018, [0.05, -0.004, -0.018], 0x6a4a30);
  a.ball(0.007, [0, -0.005, 0.03], 0xb0322c, 1);
}

function gong(a: Carver): void {
  a.box([0.13, 0.03, 0.13], [0, -0.015, 0], WALNUT, 0.01);
  a.cylinder(0.014, 0.05, [0, -0.025, 0], IRON, 0, 8, { turn: [UP, 0, 0] });
  turned(a, [[0.125, 0], [0.12, 0.03], [0.08, 0.055], [0.022, 0.066], [0, 0.066]], [0, -0.06, 0], BRASS, 20, { turn: [UP, 0, 0] });
  a.ball(0.016, [0, -0.13, 0], STEEL, 1);
  a.tube([[0, -0.03, 0.05], [0, -0.09, 0.15], [0, -0.14, 0.15]], 0.006, IRON, 5);
}

function gongCord(a: Carver): void {
  a.tube([[0, -0.14, 0.15], [0.01, -0.145, -0.06], [0, -0.14, -0.26]], 0.005, 0xb0322c, 5);
  a.ball(0.02, [0, -0.14, -0.275], WALNUT, 1);
}

function display(a: Carver): void {
  for (const z of DISPLAY.rows) {
    a.box([DISPLAY.long, DISPLAY.deep, 0.022], [0, -DISPLAY.deep / 2, z - 0.011], OAK, 0.004);
    for (const s of SIDES) a.box([DISPLAY.long - 0.03, 0.005, 0.006], [0, -DISPLAY.deep / 2 + s * 0.036, z + 0.003], STEEL);
  }
  for (const s of SIDES) a.box([0.02, DISPLAY.deep, 0.52], [s * (DISPLAY.long / 2), -DISPLAY.deep / 2, 0.22], WALNUT, 0.004);
}

function coatRail(a: Carver): void {
  a.box([0.62, 0.02, 0.1], [0, -0.01, 0], OAK, 0.006);
  a.box([0.62, 0.2, 0.018], [0, -0.1, 0.12], OAK, 0.006);
  for (const s of SIDES) a.tube([[s * 0.26, -0.015, 0.02], [s * 0.26, -0.09, 0.05], [s * 0.26, -0.18, 0.11]], 0.008, BRASS, 6);
  along(4, 0.6, (x) => a.tube([[x, -0.02, 0.005], [x, -0.07, -0.02], [x, -0.09, 0.02]], 0.008, BRASS, 6));
}

function conductorsBag(a: Carver): void {
  a.tube([[-0.09, -0.08, -0.32], [-0.06, -0.075, -0.1], [0, -0.07, 0], [0.06, -0.075, -0.1], [0.09, -0.08, -0.32]], 0.009, 0x5a3a26, 5);
  a.box([0.23, 0.09, 0.17], [0, -0.08, -0.4], 0x8a5a38, 0.02);
  a.box([0.235, 0.02, 0.1], [0, -0.128, -0.36], 0x6f4426, 0.01);
  a.ball(0.013, [0, -0.142, -0.4], BRASS, 1);
  for (let i = 0; i < 3; i += 1) a.cylinder(0.018, 0.05, [-0.06 + i * 0.06, -0.085, -0.33], TICKETS[i]!, 0, 10);
}

function openTram(a: Carver): void {
  for (const x of SIDES) {
    a.box([0.03, 0.15, 0.07], [x * 0.15, 0, 0.035], OAK, 0.004);
    for (const y of SIDES) a.box([0.03, 0.02, 0.03], [x * 0.15, y * 0.065, 0.082], OAK);
  }
  a.box([0.46, 0.1, 0.012], [0, 0, 0.082], IRON, 0.003);
  for (const x of [-0.13, -0.05]) for (const y of SIDES) a.cylinder(0.026, 0.01, [x, y * 0.058 + 0.005, 0.066], STEEL, 0, 12, { turn: [UP, 0, 0] });
  a.box([0.1, 0.055, 0.045], [-0.09, 0, 0.111], 0x8c5a34, 0.008);
  a.cylinder(0.02, 0.05, [-0.04, 0, 0.111], 0xc98a45, 0, 12, { turn: [0, UP, 0] });
  for (let i = 0; i < 4; i += 1) a.tube([[0.01, -0.02 + i * 0.013, 0.11], [0.06, -0.03 + i * 0.018, 0.15 + (i % 2) * 0.02], [0.13, -0.035 + i * 0.022, 0.093]], 0.003, [0xb0322c, 0xe0a030, 0x3f86b8, GREEN][i]!, 4);
  for (let i = 0; i < 4; i += 1) for (const y of SIDES) a.box([0.03, 0.026, 0.03], [0.06 + i * 0.045, y * 0.028, 0.104], i === 3 && y > 0 ? 0xb0322c : OAK, 0.004);
  a.ball(0.01, [0.226, 0, 0.1], 0xfff0c0, 1, LIT);
}

function tramShell(a: Carver): void {
  const [long, wide] = [0.46, 0.11];
  for (const y of SIDES) {
    a.box([long, 0.006, 0.07], [0, (y * wide) / 2, 0.035], WHITE, 0, PAINTED);
    a.box([long, 0.007, 0.02], [0, (y * wide) / 2, 0.135], CREAM);
    along(7, long, (x) => a.box([0.012, 0.006, 0.06], [x, (y * wide) / 2, 0.1], CREAM));
  }
  for (const x of SIDES) {
    a.box([0.006, wide, 0.07], [(x * long) / 2, 0, 0.035], WHITE, 0, PAINTED);
    a.box([0.007, wide, 0.02], [(x * long) / 2, 0, 0.135], CREAM);
    for (const y of SIDES) a.box([0.006, 0.012, 0.06], [(x * long) / 2, (y * wide) / 2, 0.1], CREAM);
  }
  a.write("4", 0.05, [0.17, -wide / 2 - 0.004, 0.037], 0xe8c878, [0, 0, 0], 0.004);
}

function repairTools(a: Carver): void {
  a.box([0.26, 0.17, 0.008], [0, 0, 0.004], 0x7a3b2e);
  const handles = [0xb0322c, 0xe0a030, 0x3f86b8] as const;
  handles.forEach((color, i) => {
    const x = -0.09 + i * 0.045;
    a.tube([[x, -0.065, 0.018], [x, 0.0, 0.018]], 0.009, color, 6);
    a.tube([[x, 0.0, 0.018], [x + 0.004, 0.07, 0.014]], 0.003, STEEL, 4);
  });
  turned(a, [[0.03, 0], [0.034, 0.018], [0.03, 0.018], [0.028, 0.004], [0, 0.004]], [0.075, -0.035, 0.008], STEEL, 12);
  for (let i = 0; i < 7; i += 1) a.cylinder(0.005, 0.006, [0.075 + Math.cos(i * 2.4) * 0.016, -0.035 + Math.sin(i * 2.4) * 0.016, 0.013], BRASS, 0, 6);
  for (const y of [0.03, 0.06]) a.cylinder(0.024, 0.01, [0.07 + y * 0.3, y, 0.008], IRON, 0, 12);
}

export const TRAM_KEEPSAKES: Recipes = {
  ...Object.fromEntries(SCENES.map((scene, i) => [`tram_photo_${i}`, made(80 + i, (a) => photo(a, scene), 0)])),
  tram_tickets: made(84, ticketBoard, 0),
  tram_ticket: made(83, freshTicket, 0),
  tram_gong: made(85, gong, 0.1),
  tram_gong_cord: made(86, gongCord, 0),
  tram_display: made(87, display, 0.1),
  tram_rail: made(88, coatRail, 0.1),
  tram_bag: made(89, conductorsBag, 0.1),
  tram_open: made(90, openTram, 0.1),
  tram_shell: made(91, tramShell, 0.1),
  tram_tools: made(92, repairTools, 0),
};
