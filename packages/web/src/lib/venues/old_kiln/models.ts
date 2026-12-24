import { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import { blend, GLOW_CODE, LACQUER_CODE, mix, type Vec } from "../../world/sculptor.ts";
import { IRON, SIDES } from "../../world/shopJoinery.ts";
import { heightOf, radiusAt } from "../pottery/clay.ts";
import { MISSING, OLD_POTS } from "../pottery/song.ts";
import type { Recipes } from "../venue.ts";
import { type Chamber, CRAWLWAY, digOldKiln, LIFT, PASSAGE } from "./plan.ts";

const BRICK = 0.24;
const COURSES = 26;
const RIBS = 5;
const ROOF = 0.86;
const [FRESH, ANCIENT] = [0xa2583f, 0x4b3a36] as const;
const [ASH, GLASS, SOOT, SAND] = [0xb9ae94, 0x6f8a5c, 0x1f1917, 0x8d7a63] as const;
const DOORWAY = { halfWidth: PASSAGE.halfWidth, height: 1.98 } as const;

interface Vault {
  readonly halfWidth: number;
  readonly height: number;
}

function archAt({ halfWidth, height }: Vault, share: number): readonly [x: number, z: number] {
  const [cos, sin] = [Math.cos(Math.PI * (1 - share)), Math.sin(Math.PI * share)];
  return [halfWidth * Math.sign(cos) * Math.abs(cos) ** ROOF, height * Math.max(0, sin) ** ROOF];
}

function brickSkin(a: Carver, age: number): (height: number) => Skin {
  return (height) => {
    const brick = blend(blend(FRESH, ANCIENT, age), a.random() < 0.5 ? 0x7b4a38 : 0x8f6a52, a.random() * 0.5);
    const isGlassy = a.random() < age * height * 0.75;
    if (isGlassy) return { color: blend(brick, GLASS, 0.35 + a.random() * 0.4), code: LACQUER_CODE };
    return { color: blend(blend(brick, SOOT, height * 0.35), ASH, (1 - height) ** 4 * 0.5) };
  };
}

function lineTunnel(a: Carver, vault: Vault, length: number, floor: number, age: number): void {
  const [skin, bays] = [brickSkin(a, age), Math.max(2, Math.round(length / BRICK))];
  const rows = Array.from({ length: bays + 1 }, (_, bay) => Array.from({ length: COURSES + 1 }, (__, course): Vec => {
    const [x, z] = archAt(vault, course / COURSES);
    const worn = 1 + (bay % 2 ? 0.006 : -0.004);
    return [x * worn, (bay / bays - 0.5) * length, floor + z * worn];
  }));
  a.sheet(rows, [0, 0, floor + vault.height * 3], (_, course) => skin(Math.sin((Math.PI * (course + 0.5)) / COURSES)), 14);
}

function closeEnd(a: Carver, vault: Vault, y: number, age: number, isOpen: boolean): void {
  const skin = brickSkin(a, age);
  const inner: Vault = isOpen ? DOORWAY : { halfWidth: 0.001, height: 0.001 };
  const rows = Array.from({ length: RIBS + 1 }, (_, rib) => Array.from({ length: COURSES + 1 }, (__, course): Vec => {
    const [[x0, z0], [x1, z1]] = [archAt(inner, course / COURSES), archAt(vault, course / COURSES)];
    return [mix(x0, x1, rib / RIBS), y, mix(z0, z1, rib / RIBS)];
  }));
  a.sheet(rows, [0, y * 3, 1], (rib, course) => skin((Math.sin((Math.PI * (course + 0.5)) / COURSES) * (rib + 0.5)) / RIBS), 14);
}

function paveFloor(a: Carver, halfWidth: number, length: number, z: number, age: number): void {
  const [across, along] = [Math.max(2, Math.round((halfWidth * 2) / 0.42)), Math.max(1, Math.round(length / 0.3))];
  const rows = Array.from({ length: along + 1 }, (_, row) => Array.from({ length: across + 1 }, (__, column): Vec => [(column / across - 0.5) * halfWidth * 2, (row / along - 0.5) * length, z]));
  a.sheet(rows, [0, 0, z - 1], () => ({ color: blend(blend(SAND, ANCIENT, age * 0.5), ASH, a.random() * 0.45) }));
}

function setNiche(a: Carver, chamber: Chamber, side: number): void {
  const up = chamber.niche[1] - chamber.floor;
  const wall = side * (chamber.halfWidth - 0.02);
  a.box([0.46, 0.62, 0.07], [side * (chamber.halfWidth - 0.24), 0, up - 0.035], 0x94826c, 0.015);
  for (const y of SIDES) a.box([0.3, 0.09, 0.2], [side * (chamber.halfWidth - 0.16), y * 0.2, up - 0.17], 0x75614f, 0.02);
  const arch = 11;
  for (let i = 0; i <= arch; i += 1) {
    const turn = (i / arch) * Math.PI;
    a.box([0.16, 0.12, 0.1], [wall - side * 0.12, Math.cos(turn) * 0.4, up + 0.3 + Math.sin(turn) * 0.36], blend(FRESH, ASH, 0.3 + a.random() * 0.3), 0.012, { turn: [Math.PI / 2 - turn, 0, 0] });
  }
}

function leaveSoot(a: Carver, chamber: Chamber, side: number): void {
  const pot = OLD_POTS[MISSING]!;
  const [up, tall] = [chamber.niche[1] - chamber.floor, heightOf(pot)];
  const x = side * (chamber.halfWidth - 0.13);
  const levels = 14;
  const outline = (grown: number, at: number) => Array.from({ length: levels + 1 }, (_, i): Vec[] => {
    const wide = radiusAt(pot, i / levels) + grown;
    const z = up + (i / levels) * (tall + grown);
    return [[at, -wide, z], [at, wide, z]];
  });
  a.sheet(outline(0.09, x + side * 0.012), [x + side, 0, up], () => ({ color: SOOT }));
  a.sheet(outline(0, x), [x + side, 0, up], () => ({ color: 0xd9c4a2 }));
}

const { chambers } = digOldKiln(() => 0);

function carveChamber(chamber: Chamber, i: number): () => Carver {
  return () => {
    const a = new Carver(4300 + i, 0.45);
    const [age, length] = [i / (chambers.length - 1), chamber.out[1] - chamber.out[0]];
    lineTunnel(a, chamber, length, 0, age);
    closeEnd(a, chamber, -length / 2, age, true);
    closeEnd(a, chamber, length / 2, age, i < chambers.length - 1);
    paveFloor(a, chamber.halfWidth, length, 0, age);
    const side = i % 2 === 0 ? 1 : -1;
    setNiche(a, chamber, side);
    if (i === MISSING) leaveSoot(a, chamber, side);
    for (let ember = 0; ember < 5; ember += 1) {
      const y = (ember / 4 - 0.5) * (length - 0.8);
      a.box([0.09, 0.26, 0.012], [-side * (chamber.halfWidth - 0.34), y, 0.012], IRON, 0.002);
      a.box([0.05, 0.2, 0.006], [-side * (chamber.halfWidth - 0.34), y, 0.021], 0xff7a2e, 0, { glow: true });
    }
    return a;
  };
}

export const MODELS: Recipes = {
  ...Object.fromEntries(chambers.map((chamber, i) => [`chamber${i + 1}`, carveChamber(chamber, i)])),
  passage: () => {
    const a = new Carver(4310, 0.35);
    const length = PASSAGE.steps * PASSAGE.tread;
    lineTunnel(a, { halfWidth: DOORWAY.halfWidth, height: DOORWAY.height + PASSAGE.steps * PASSAGE.riser }, length, -PASSAGE.steps * PASSAGE.riser, 0.5);
    for (let i = 0; i < PASSAGE.steps; i += 1) {
      const top = -(i + 1) * PASSAGE.riser;
      a.box([DOORWAY.halfWidth * 2, PASSAGE.tread, 0.3], [0, -length / 2 + (i + 0.5) * PASSAGE.tread, top - 0.15], blend(SAND, ASH, a.random() * 0.4), 0.012);
    }
    return a;
  },
  crawlway: () => {
    const a = new Carver(4311, 0.35);
    lineTunnel(a, { halfWidth: CRAWLWAY.halfWidth, height: DOORWAY.height }, CRAWLWAY.length, 0, 0);
    paveFloor(a, CRAWLWAY.halfWidth, CRAWLWAY.length, 0, 0);
    return a;
  },
  shaft: () => {
    const a = new Carver(4312, 0.35);
    const [skin, sides, courses, radius] = [brickSkin(a, 0.1), 28, 16, LIFT.half * Math.SQRT2 + 0.04];
    const rows = Array.from({ length: courses + 1 }, (_, course) => Array.from({ length: sides + 1 }, (__, side): Vec => {
      const turn = (side / sides) * Math.PI * 2;
      return [Math.sin(turn) * radius, Math.cos(turn) * radius, (course / courses) * (LIFT.sinks - 0.04)];
    }));
    a.sheet(rows, [0, 0, 1.6], (course, side) => {
      const turn = ((side + 0.5) / sides) * Math.PI * 2;
      const isWayOut = Math.cos(turn) > 0 && Math.abs(Math.sin(turn)) * radius < CRAWLWAY.halfWidth && ((course + 0.5) / courses) * LIFT.sinks < DOORWAY.height;
      return isWayOut ? null : skin(course / courses);
    }, 14);
    return a;
  },
  lift_floor: () => {
    const a = new Carver(4313, 0.2);
    const radius = LIFT.half * Math.SQRT2;
    a.cylinder(radius, 0.07, [0, 0, -0.07], 0x6e4536, 0.008, 28);
    a.ring(radius - 0.05, 0.016, [0, 0, 0.004], IRON, 28, 5);
    for (const turn of [0, Math.PI / 2]) a.box([radius * 1.86, 0.06, 0.014], [0, 0, 0.004], IRON, 0.004, { turn: [0, 0, turn] });
    return a;
  },
  first_fire: () => {
    const a = new Carver(4314, 0);
    const arch = Array.from({ length: 7 }, (_, i) => i / 6);
    a.sheet([arch.map((share): Vec => [archAt({ halfWidth: 0.7, height: 1.25 }, share)[0], 0, 0.02]), arch.map((share): Vec => { const [x, z] = archAt({ halfWidth: 0.7, height: 1.25 }, share); return [x, 0, 0.02 + z]; })], [0, 3, 0.5], () => ({ color: 0xff8a3a, code: GLOW_CODE }));
    for (let bar = -2; bar <= 2; bar += 1) a.box([0.045, 0.05, archAt({ halfWidth: 0.7, height: 1.25 }, 0.5 + bar * 0.12)[1]], [bar * 0.24, -0.05, 0.62 * archAt({ halfWidth: 0.7, height: 1 }, 0.5 + bar * 0.12)[1]], IRON, 0.006);
    return a;
  },
};
