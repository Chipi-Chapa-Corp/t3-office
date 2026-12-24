import { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import { blend, GLOW_CODE, LACQUER_CODE, mix, type Vec } from "../../world/sculptor.ts";
import { IRON, SIDES } from "../../world/shopJoinery.ts";
import { heightOf, radiusAt } from "../pottery/clay.ts";
import { MISSING, OLD_POTS } from "../pottery/song.ts";
import type { Recipes } from "../venue.ts";
import { KILN_AT } from "../pottery/sizes.ts";
import { archAt, type Chamber, CRAWLWAY, digOldKiln, LIFT, NICHE, PASSAGE, type Vault } from "./plan.ts";

const BRICK = 0.36;
const COURSES = 34;
const RIBS = 6;
const OVERLAP = 1.04;
const [FRESH, ANCIENT] = [0x9c5a42, 0x54423b] as const;
const [ASH, GLASS, THICK_GLASS, SOOT, SAND, STONE] = [0xa99f88, 0x5d7350, 0x38503f, 0x1d1715, 0x85745e, 0x8a7966] as const;
const DOORWAY: Vault = { halfWidth: PASSAGE.halfWidth, height: 1.98 };
const EMBER = 0xd8480c;

type SkinAt = (brick: number, along: number, height: number) => Skin;

function brickSkin(a: Carver, age: number): SkinAt {
  const [phase, bricks] = [a.random() * 9, new Map<number, number>()];
  const toneOf = (brick: number) => {
    if (!bricks.has(brick)) bricks.set(brick, a.random());
    return bricks.get(brick)!;
  };
  return (brick, along, height) => {
    const tone = toneOf(brick);
    const clay = blend(blend(FRESH, ANCIENT, age * 0.8), tone < 0.5 ? SOOT : ASH, Math.abs(tone - 0.5) * 0.34);
    const hangs = 1.02 - age * 0.62 + 0.13 * Math.sin(along * 2.3 + phase) + 0.09 * Math.sin(along * 6.1 + phase * 2);
    if (height > hangs) return { color: blend(GLASS, THICK_GLASS, Math.min(1, (height - hangs) * 2.2) * 0.8 + tone * 0.2), code: LACQUER_CODE };
    return { color: blend(blend(clay, SOOT, height ** 3 * 0.55), ASH, (1 - height) ** 5 * 0.4) };
  };
}

function lineTunnel(a: Carver, vault: Vault, length: number, floor: number, age: number): void {
  const [skin, bays] = [brickSkin(a, age), Math.max(2, Math.round((length / BRICK) * 2))];
  const rows = Array.from({ length: bays + 1 }, (_, bay) => Array.from({ length: COURSES + 1 }, (__, course): Vec => {
    const [x, z] = archAt(vault, course / COURSES);
    const worn = 1 + (course % 2 ? 0.004 : -0.004);
    return [x * worn, (bay / bays - 0.5) * length * 1.004, floor - 0.02 + z * worn];
  }));
  a.sheet(rows, [0, 0, floor + vault.height * 3], (bay, course) => {
    const brick = Math.floor((bay + (course % 2)) / 2) * COURSES + course;
    return skin(brick, (bay / bays) * length, Math.sin((Math.PI * (course + 0.5)) / COURSES));
  }, 14);
}

function closeEnd(a: Carver, vault: Vault, y: number, age: number, isOpen: boolean): void {
  const skin = brickSkin(a, age);
  const inner: Vault = isOpen ? DOORWAY : { halfWidth: 0.001, height: 0.001 };
  const outer: Vault = { halfWidth: vault.halfWidth * OVERLAP, height: vault.height * OVERLAP };
  const rows = Array.from({ length: RIBS + 1 }, (_, rib) => Array.from({ length: COURSES + 1 }, (__, course): Vec => {
    const [[x0, z0], [x1, z1]] = [archAt(inner, course / COURSES), archAt(outer, course / COURSES)];
    return [mix(x0, x1, rib / RIBS), y, mix(z0, z1, rib / RIBS) - 0.02];
  }));
  a.sheet(rows, [0, y * 3, 1], (rib, course) => {
    const [x, z] = archAt(outer, (course + 0.5) / COURSES);
    const share = (rib + 0.5) / RIBS;
    return skin(rib * COURSES + Math.floor((course + (rib % 2)) / 2), x * share, Math.min(1, (mix(isOpen ? DOORWAY.height * 0.8 : 0, z, share) / vault.height) * 0.95));
  }, 14);
}

function paveFloor(a: Carver, halfWidth: number, length: number, z: number, age: number): void {
  const [across, along] = [Math.max(2, Math.round((halfWidth * 2) / 0.42)), Math.max(1, Math.round(length / 0.3))];
  const rows = Array.from({ length: along + 1 }, (_, row) => Array.from({ length: across + 1 }, (__, column): Vec => [(column / across - 0.5) * halfWidth * 2 * OVERLAP, (row / along - 0.5) * length * 1.01, z]));
  a.sheet(rows, [0, 0, z - 1], () => ({ color: blend(blend(SAND, ANCIENT, age * 0.5), ASH, a.random() * 0.45) }));
}

function setNiche(a: Carver, chamber: Chamber, side: number, isEmpty: boolean): void {
  const up = NICHE.up;
  const x = chamber.niche[0] - KILN_AT[0];
  const back = x + side * (NICHE.deep / 2);
  a.box([NICHE.deep + 0.1, 0.72, 0.08], [x + side * 0.03, 0, up - 0.04], STONE, 0.016);
  a.box([NICHE.deep - 0.06, 0.4, up - 0.08], [x + side * 0.08, 0, (up - 0.08) / 2], blend(STONE, SOOT, 0.25), 0.03, { taper: 0.82 });
  for (const y of SIDES) a.box([NICHE.deep - 0.04, 0.07, NICHE.tall], [x + side * 0.03, y * 0.31, up + NICHE.tall / 2], blend(STONE, ASH, a.random() * 0.3), 0.012);
  a.box([NICHE.deep + 0.12, 0.78, 0.09], [x + side * 0.02, 0, up + NICHE.tall + 0.045], STONE, 0.02);
  a.box([NICHE.deep - 0.02, 0.5, 0.07], [x + side * 0.03, 0, up + NICHE.tall + 0.12], blend(STONE, ASH, 0.3), 0.02);
  a.box([0.03, 0.56, NICHE.tall], [back - side * 0.015, 0, up + NICHE.tall / 2], isEmpty ? SOOT : blend(STONE, SOOT, 0.55));
  if (isEmpty) leaveOutline(a, back - side * 0.034, up, side);
}

function leaveOutline(a: Carver, x: number, up: number, side: number): void {
  const pot = OLD_POTS[MISSING]!;
  const [levels, tall] = [18, heightOf(pot)];
  const outline = Array.from({ length: levels + 1 }, (_, i): Vec[] => {
    const wide = radiusAt(pot, i / levels);
    return [-1, -0.4, 0.4, 1].map((y): Vec => [x, y * wide, up + (i / levels) * tall]);
  });
  a.sheet(outline, [x + side, 0, up], (level, column) => ({ color: blend(0xa9805f, SOOT, (column === 1 ? 0.05 : 0.22) + a.random() * 0.1 + (level > levels - 2 ? 0.1 : 0)) }));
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
    setNiche(a, chamber, side, i === MISSING);
    for (let ember = 0; ember < 5; ember += 1) {
      const y = (ember / 4 - 0.5) * (length - 0.8);
      a.box([0.09, 0.26, 0.012], [-side * (chamber.halfWidth - 0.34), y, 0.012], IRON, 0.002);
      a.box([0.05, 0.2, 0.006], [-side * (chamber.halfWidth - 0.34), y, 0.021], EMBER, 0, { glow: true });
    }
    return a;
  };
}

export const MODELS: Recipes = {
  ...Object.fromEntries(chambers.map((chamber, i) => [`chamber${i + 1}`, carveChamber(chamber, i)])),
  passage: () => {
    const a = new Carver(4310, 0.35);
    const length = PASSAGE.steps * PASSAGE.tread;
    lineTunnel(a, { halfWidth: DOORWAY.halfWidth * OVERLAP, height: DOORWAY.height * 1.01 + PASSAGE.steps * PASSAGE.riser }, length, -PASSAGE.steps * PASSAGE.riser, 0.5);
    a.box([DOORWAY.halfWidth * 2.1, 0.04, 0.34], [0, -length / 2 - 0.01, -0.175], blend(SAND, ASH, 0.2));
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
      return isWayOut ? null : skin(course * sides + Math.floor((side + (course % 2)) / 2), side * 0.2, (course / courses) * 0.6);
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
    const [mouth, arch, rises]: [Vault, number[], number[]] = [{ halfWidth: 0.72, height: 1.3 }, Array.from({ length: 13 }, (_, i) => i / 12), [0, 0.3, 0.6, 1]];
    a.sheet(rises.map((rise) => arch.map((share): Vec => {
      const [x, z] = archAt(mouth, share);
      return [x, 0, 0.02 + z * rise];
    })), [0, 3, 0.5], (rise) => ({ color: [0xe8761c, EMBER, 0x9c2408][rise]!, code: GLOW_CODE }));
    for (let i = 0; i <= 12; i += 1) {
      const [x, z] = archAt({ halfWidth: 0.82, height: 1.4 }, i / 12);
      a.box([0.17, 0.2, 0.16], [x, -0.08, Math.max(0.08, z)], blend(ANCIENT, SOOT, a.random() * 0.5), 0.016, { turn: [0, Math.PI * (0.5 - i / 12), 0] });
    }
    for (let bar = -2; bar <= 2; bar += 1) {
      const tall = archAt(mouth, 0.5 + bar * 0.13)[1];
      a.box([0.04, 0.04, tall], [bar * 0.25, -0.06, tall / 2], IRON, 0.006);
    }
    a.box([1.3, 0.04, 0.05], [0, -0.07, 0.55], IRON, 0.006);
    for (let i = 0; i < 9; i += 1) a.ball(0.07 + a.random() * 0.05, [(i / 8 - 0.5) * 1.15, -0.14 - a.random() * 0.12, 0.05], i % 3 === 0 ? EMBER : SOOT, 1, i % 3 === 0 ? { glow: true } : { rough: 0.2 });
    return a;
  },
};
