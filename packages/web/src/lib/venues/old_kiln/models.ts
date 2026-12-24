import { Carver } from "../../world/carver.ts";
import type { Skin } from "../../world/mesh.ts";
import type { Answer } from "../../world/register.ts";
import { blend, GLOW_CODE, LACQUER_CODE, mix, type Vec } from "../../world/sculptor.ts";
import { IRON, SIDES, TAU } from "../../world/shopJoinery.ts";
import { type Clay, heightOf, innerRadius, radiusAt } from "../pottery/clay.ts";
import { MISSING, OLD_POTS } from "../pottery/song.ts";
import { KILN, KILN_AT } from "../pottery/sizes.ts";
import { archAt, type Chamber, CRAWLWAY, digOldKiln, LIFT, NICHE, OVERLAP, PASSAGE, type Vault } from "./plan.ts";

const BRICK = 0.44;
const COURSES = 22;
const RIBS = 6;
const [FRESH, ANCIENT] = [0x9c5a42, 0x54423b] as const;
const [HONEY, ASH, GLASS, THICK_GLASS, SOOT, SAND, STONE] = [0x8a6a35, 0xa99f88, 0x5d7350, 0x38503f, 0x1d1715, 0x85745e, 0x8a7966] as const;
const DOORWAY: Vault = { halfWidth: PASSAGE.halfWidth, height: PASSAGE.height };
const [EMBER, PALE] = [0xa82a04, 0xa9805f] as const;

const [PICKED, TONES] = [0.2, [SOOT, ASH, 0xb0603f, 0x6d3b30]] as const;
const GLAZE = { every: 0.085, across: 10, thick: 0.022, lip: 0.03, drip: 0.13 } as const;

type SkinAt = (brick: number, height: number) => Skin;

function brickSkin(a: Carver, age: number): SkinAt {
  const [fired, picked] = [blend(FRESH, ANCIENT, age * 0.8), new Map<number, number>()];
  return (brick, height) => {
    if (!picked.has(brick)) picked.set(brick, a.random() < PICKED ? blend(fired, TONES[Math.floor(a.random() * TONES.length)]!, 0.2) : fired);
    const smoked = Math.round(height * 8) / 8;
    return { color: blend(blend(picked.get(brick)!, SOOT, smoked ** 3 * 0.6), ASH, (1 - smoked) ** 5 * 0.4) };
  };
}

function pourGlaze(a: Carver, vault: Vault, length: number, age: number): void {
  const columns = Math.round(length / GLAZE.every);
  const runs = SIDES.map(() => Array.from({ length: Math.round(length / 0.42) }, () => ({ at: a.random() * length, wide: GLAZE.drip * (0.8 + a.random() * 0.7), long: a.random() ** 2 * (0.1 + age * 0.34) })));
  const edgeAt = (along: number, drips: (typeof runs)[number]) => {
    const longest = Math.max(...drips.map(({ at, wide, long }) => (0.04 + long) * Math.sqrt(Math.max(0, 1 - ((along - at) / wide) ** 2))));
    return 0.97 - age * 0.38 + 0.02 * Math.sin(along * 1.9 + drips[0]!.at) - longest;
  };
  const shareAt = (height: number) => Math.asin(Math.min(1, height)) / Math.PI;
  const rows = Array.from({ length: columns + 1 }, (_, column) => {
    const along = (column / columns) * length;
    const [from, to] = [shareAt(edgeAt(along, runs[0]!)), 1 - shareAt(edgeAt(along, runs[1]!))];
    return Array.from({ length: GLAZE.across + 1 }, (__, i): Vec => {
      const isEdge = i === 0 || i === GLAZE.across;
      const inner = (i - 1) / (GLAZE.across - 2);
      const [x, z] = archAt(vault, isEdge ? (i === 0 ? from : to) : mix(from, to, inner));
      const swells = isEdge ? 1.004 : 1 - GLAZE.thick * (i === 1 || i === GLAZE.across - 1 ? 1.5 : 1);
      return [x * swells, along - length / 2, z * swells - (isEdge ? GLAZE.lip : 0)];
    });
  });
  const [thin, thick] = [blend(HONEY, GLASS, 0.3 + age * 0.7), blend(GLASS, THICK_GLASS, 0.3 + age * 0.7)];
  a.sheet(rows, [0, 0, vault.height * 3], (_, i) => ({ color: i < 2 || i > GLAZE.across - 3 ? thick : thin, code: LACQUER_CODE }), 70);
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
    return skin(brick, Math.sin((Math.PI * (course + 0.5)) / COURSES));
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
    const [, z] = archAt(outer, (course + 0.5) / COURSES);
    const share = (rib + 0.5) / RIBS;
    return skin(rib * COURSES + Math.floor((course + (rib % 2)) / 2), Math.min(1, (mix(isOpen ? DOORWAY.height * 0.8 : 0, z, share) / vault.height) * 0.95));
  }, 14);
}

function paveFloor(a: Carver, halfWidth: number, length: number, z: number, age: number): void {
  const [across, along] = [Math.max(2, Math.round((halfWidth * 2) / 0.42)), Math.max(1, Math.round(length / 0.3))];
  const rows = Array.from({ length: along + 1 }, (_, row) => Array.from({ length: across + 1 }, (__, column): Vec => [(column / across - 0.5) * halfWidth * 2 * OVERLAP, (row / along - 0.5) * length * 1.01, z]));
  a.sheet(rows, [0, 0, z - 1], () => ({ color: blend(blend(SAND, ANCIENT, age * 0.5), ASH, a.random() * 0.45) }));
}

function setNiche(a: Carver, chamber: Chamber, side: number, age: number, isEmpty: boolean): void {
  const up = NICHE.up;
  const x = chamber.niche[0] - KILN_AT[0];
  const back = x + side * (NICHE.deep / 2);
  const stone = blend(STONE, ANCIENT, age * 0.45);
  const settled = () => (a.random() - 0.5) * 0.09 * age;
  a.box([NICHE.deep + 0.1, 0.72, 0.08], [x + side * 0.03, 0, up - 0.04], stone, 0.016);
  a.box([NICHE.deep - 0.06, 0.4, up - 0.08], [x + side * 0.08, 0, (up - 0.08) / 2], blend(stone, SOOT, 0.25), 0.03, { taper: 0.82 });
  for (const y of SIDES) a.box([NICHE.deep - 0.04, 0.07 + age * 0.03, NICHE.tall], [x + side * 0.03, y * 0.31, up + NICHE.tall / 2], blend(stone, ASH, a.random() * 0.3), 0.012, { turn: [settled(), 0, settled()] });
  a.box([NICHE.deep + 0.12, 0.78, 0.09 + age * 0.05], [x + side * 0.02, 0, up + NICHE.tall + 0.045], stone, 0.02, { turn: [settled(), 0, settled()] });
  if (age < 0.6) a.box([NICHE.deep - 0.02, 0.5, 0.07], [x + side * 0.03, 0, up + NICHE.tall + 0.12], blend(stone, ASH, 0.3), 0.02);
  a.box([0.03, 0.56, NICHE.tall], [back - side * 0.015, 0, up + NICHE.tall / 2], isEmpty ? SOOT : blend(stone, SOOT, 0.55));
  if (isEmpty) leaveOutline(a, back - side * 0.034, up, side);
}

function leaveOutline(a: Carver, x: number, up: number, side: number): void {
  const pot = OLD_POTS[MISSING]!;
  const [levels, tall] = [24, heightOf(pot)];
  const ringed = (wider: number, further: number, color: number) => {
    const rows = Array.from({ length: levels + 1 }, (_, i): Vec[] => SIDES.map((y): Vec => [x - side * further, y * (radiusAt(pot, i / levels) + wider), up + (i / levels) * (tall + wider)]));
    a.sheet(rows, [x + side, 0, up], () => ({ color }));
  };
  ringed(0.014, 0, blend(PALE, SOOT, 0.72));
  ringed(0, 0.002, blend(PALE, SOOT, 0.3));
}

function ageInFire(clay: Clay, nth: number): () => Carver {
  return () => {
    const a = new Carver(4320 + nth, 0.2);
    const [bare, glazed, sides, tall, phase] = [6, 9, 24, heightOf(clay), a.random() * 9];
    const ring = (radius: number, up: number) => Array.from({ length: sides + 1 }, (_, side): Vec => [Math.cos((side / sides) * TAU) * radius, Math.sin((side / sides) * TAU) * radius, up]);
    const drip = (side: number) => 0.42 + 0.13 * Math.sin((side / sides) * TAU * 3 + phase) + 0.06 * Math.sin((side / sides) * TAU * 5 - phase);
    const glaze: Skin = { color: blend(GLASS, HONEY, nth / OLD_POTS.length), code: LACQUER_CODE };
    const wall = (from: (side: number) => number, to: (side: number) => number, rows: number, proud: number, skin: Skin) =>
      a.sheet(Array.from({ length: rows + 1 }, (_, row) => Array.from({ length: sides + 1 }, (__, side): Vec => {
        const [turn, level] = [(side / sides) * TAU, mix(from(side), to(side), row / rows)];
        const radius = radiusAt(clay, level) + (row > 0 ? proud : 0);
        return [Math.cos(turn) * radius, Math.sin(turn) * radius, level * tall];
      })), [0, 0, tall / 2], () => skin, 60);
    wall(() => 0, drip, bare, 0, { color: blend(FRESH, SOOT, 0.35) });
    wall(drip, () => 1, glazed, 0.0025, glaze);
    const lip = innerRadius(radiusAt(clay, 1), clay.raised);
    a.sheet([ring(radiusAt(clay, 1), tall), ring(lip, tall + 0.002)], [0, 0, 0], () => glaze, 60);
    a.sheet([1, 0.85, 0.6].map((level) => ring(level === 0.6 ? 0.001 : innerRadius(radiusAt(clay, level), clay.raised), level * tall)), [0, 0, tall * 3], () => ({ color: SOOT }), 60);
    return a;
  };
}

function layFireChannel(a: Carver, x: number, length: number): void {
  a.box([0.2, length, 0.012], [x, 0, 0.008], IRON, 0.003);
  a.box([0.12, length - 0.1, 0.006], [x, 0, 0.017], EMBER, 0, { glow: true });
  const bars = Math.round(length / 0.16);
  for (let bar = 1; bar < bars; bar += 1) a.box([0.15, 0.045, 0.014], [x, (bar / bars - 0.5) * length, 0.022], IRON, 0.003);
}

const { chambers } = digOldKiln(() => 0);

function carveChamber(chamber: Chamber, i: number): () => Carver {
  return () => {
    const a = new Carver(4300 + i, 0.45);
    const [age, length] = [i / (chambers.length - 1), chamber.out[1] - chamber.out[0]];
    lineTunnel(a, chamber, length, 0, age);
    pourGlaze(a, chamber, length, age);
    closeEnd(a, chamber, -length / 2, age, true);
    closeEnd(a, chamber, length / 2, age, i < chambers.length - 1);
    paveFloor(a, chamber.halfWidth, length, 0, age);
    const side = i % 2 === 0 ? 1 : -1;
    setNiche(a, chamber, side, age, i === MISSING);
    layFireChannel(a, -side * (chamber.halfWidth - 0.34), length);
    return a;
  };
}

export const MODELS = {
  ...Object.fromEntries(OLD_POTS.map((clay, i) => [`old_pot${i + 1}`, ageInFire(clay, i)])),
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
    const [skin, sides, courses, radius] = [brickSkin(a, 0.1), 28, 16, LIFT.shaft];
    const rows = Array.from({ length: courses + 1 }, (_, course) => Array.from({ length: sides + 1 }, (__, side): Vec => {
      const turn = (side / sides) * Math.PI * 2;
      return [Math.sin(turn) * radius, Math.cos(turn) * radius, (course / courses) * (LIFT.sinks - 0.04)];
    }));
    a.sheet(rows, [0, 0, 1.6], (course, side) => {
      const turn = ((side + 0.5) / sides) * Math.PI * 2;
      const isWayOut = Math.cos(turn) > 0 && Math.abs(Math.sin(turn)) * radius < CRAWLWAY.halfWidth && ((course + 0.5) / courses) * LIFT.sinks < DOORWAY.height;
      return isWayOut ? null : skin(course * sides + Math.floor((side + (course % 2)) / 2), (course / courses) * 0.6);
    }, 14);
    return a;
  },
  chain: () => {
    const a = new Carver(4315, 0);
    const [link, low, high] = [0.075, KILN.floor - LIFT.sinks + 0.5, KILN.shelves[2] + 0.9];
    for (let i = 0; low + i * link < high; i += 1) a.ring(0.026, 0.008, [0, 0, low + i * link], IRON, 6, 3, [Math.PI / 2, 0, (i % 2) * (Math.PI / 2)]);
    a.ring(0.075, 0.014, [0, 0, low - 0.08], IRON, 14, 6, [Math.PI / 2, 0, 0]);
    return a;
  },
  first_fire: () => {
    const a = new Carver(4314, 0);
    const [mouth, stones]: [Vault, Vault] = [{ halfWidth: 0.72, height: 1.3 }, { halfWidth: 1, height: 1.58 }];
    const heights = Array.from({ length: 11 }, (_, i) => i / 10);
    a.sheet(heights.map((rise) => Array.from({ length: 13 }, (_, i): Vec => {
      const [x, z] = archAt(mouth, i / 12);
      return [x, 0, 0.02 + z * rise];
    })), [0, 3, 0.5], (row) => ({ color: blend(blend(0xf08a1c, EMBER, Math.min(1, row / 5)), 0x4a0d03, Math.max(0, row - 4) / 5), code: GLOW_CODE }));
    const profile = [[mouth, 0], [mouth, -0.2], [stones, -0.2], [stones, 0]] as const;
    const tones = heights.map(() => blend(ANCIENT, SOOT, a.random() * 0.45));
    a.sheet(profile.map(([vault, y]) => Array.from({ length: 23 }, (_, i): Vec => {
      const [x, z] = archAt(vault, i / 22);
      return [x, y, z];
    })), [0, 3, 0.7], (_, i) => ({ color: tones[Math.floor(i / 2)]! }), 20);
    for (let bar = -2; bar <= 2; bar += 1) {
      const tall = archAt(mouth, 0.5 + bar * 0.13)[1];
      a.box([0.04, 0.04, tall], [bar * 0.25, -0.06, tall / 2], IRON, 0.006);
    }
    a.box([1.3, 0.04, 0.05], [0, -0.07, 0.55], IRON, 0.006);
    for (let i = 0; i < 9; i += 1) a.ball(0.07 + a.random() * 0.05, [(i / 8 - 0.5) * 1.15, -0.14 - a.random() * 0.12, 0.05], i % 3 === 0 ? EMBER : SOOT, 1, i % 3 === 0 ? { glow: true } : { rough: 0.2 });
    return a;
  },
};

export const ANSWERS: Readonly<Record<string, Answer>> = Object.fromEntries(Object.keys(MODELS).map((name) => [name, name.startsWith("old_pot") || name === "chain" ? "use" : "built in"]));
