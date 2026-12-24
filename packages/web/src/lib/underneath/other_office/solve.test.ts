import { WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { resolveCircleCollisions } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import type { Quad } from "../../world/plan.ts";
import { seeded } from "../../world/random.ts";
import { dressShift } from "./dress.ts";
import { Reach, type Spot } from "./reach.ts";
import { COFFEE, DEEDS, giveTo, HELD_OUT } from "./riddles.ts";
import { collideSheet, planShift, quadOf, type ShiftPlan, solid, type Stand, TYPISTS } from "./shiftPlan.ts";
import { digBelow, readSketch, sketchOffice, writeSketch } from "./sketch.ts";
import { imagineOffice } from "./testing/offices.ts";
import { lengthOf, Night } from "./testing/night.ts";

const OFFICES = 60;
const STROLL = 7;
const HESITATION = 1;
const LONGEST_BRIEF = 8_192;

const plans = new Map<number, ShiftPlan>();
function planFor(seed: number): ShiftPlan {
  const plan = plans.get(seed) ?? planShift(digBelow(readSketch(writeSketch(sketchOffice(imagineOffice(seed))))));
  plans.set(seed, plan);
  return plan;
}

function collidersOf(plan: ShiftPlan) {
  const walls = [...plan.walls.map(quadOf), ...plan.fittings].map(solid);
  return [...walls, ...[...plan.furniture, ...plan.office.desks].flatMap(collideSheet)];
}

class Walker {
  readonly #colliders;
  readonly #reach: Reach;
  at: Spot = [1, 0];

  constructor(plan: ShiftPlan) {
    this.#colliders = collidersOf(plan);
    this.#reach = new Reach(plan.extent, this.#colliders);
  }

  go(to: Spot): number {
    const path = this.#reach.wayTo(to, this.at);
    expect(path.length > 0 || Math.hypot(to[0] - this.at[0], to[1] - this.at[1]) < 0.5, `a way from ${this.at} to ${to}`).toBe(true);
    const way = [this.at, ...path, to];
    let [x, y] = this.at.map((metres) => metres / WORLD_SCALE) as [number, number];
    for (const [across, out] of way) {
      const free = resolveCircleCollisions(across / WORLD_SCALE, out / WORLD_SCALE, PLAYER_COLLISION_RADIUS, this.#colliders);
      expect(Math.hypot(free.x - x, free.y - y) * WORLD_SCALE).toBeLessThan(0.6);
      [x, y] = [free.x, free.y];
    }
    expect(Math.hypot(x - to[0] / WORLD_SCALE, y - to[1] / WORLD_SCALE) * WORLD_SCALE).toBeLessThan(0.3);
    this.at = to;
    return lengthOf(way) / STROLL + HESITATION;
  }
}

function solve(night: Night, walker: Walker): void {
  const { plan } = night;
  const [first, second, third] = plan.gates;
  const go = (to: Spot) => night.wait(walker.go(to));
  const stand = (at: Stand, seconds: number) => {
    go(plan.stands[at]);
    night.hold(at, seconds);
  };
  if (!night.shift.firstGate) {
    stand("p", 5);
    go([first - 0.7, 0]);
    night.waitUntil(({ firstGate }) => firstGate, 10);
    night.tell(DEEDS.firstGate);
  }
  walker.at = [first + 0.7, 0];
  if (!night.shift.secondGate) {
    stand("q", 6);
    stand("r", 6);
    go([second - 0.7, 0]);
    night.waitUntil(({ secondGate }) => secondGate, 20);
    night.tell(DEEDS.secondGate);
  }
  walker.at = [second + 0.7, 0];
  if (night.shift.thirdGateSince === null) {
    const front = (clerk: number): Spot => [plan.clerks[clerk]![0] - 1, plan.clerks[clerk]![1]];
    go([plan.urn[0], plan.urn[1] + 0.85]);
    night.waitUntil(({ urnReadyAt, drinksUntil }) => urnReadyAt <= night.clock && drinksUntil.every((until) => until <= night.clock), COFFEE.brewing + 1);
    if (!night.shift.cups.has("me")) night.tell(DEEDS.pour);
    go(front(0));
    for (const clerk of [0, 1, 2]) {
      if (clerk < 2) night.hold(HELD_OUT, 2.5);
      const heldOutAt = night.clock - 2.5;
      night.wait(HESITATION);
      night.tell(giveTo(clerk));
      if (clerk === 2) break;
      night.wait(heldOutAt + 10.5 - night.clock);
      night.tell(DEEDS.take);
    }
    expect(night.shift.thirdGateSince).not.toBeNull();
  }
  walker.at = [third + 0.7, 0];
  if (!night.shift.isAcross) {
    stand("c", 8);
    go([plan.gap[0] - 0.6, 0]);
    night.waitUntil(({ deck }) => deck > 0.1, 10);
    night.waitUntil(({ deck }) => deck === plan.gap[1] - plan.gap[0] - 2, 8);
    night.tell(DEEDS.brink);
  }
  walker.at = [plan.gap[1] + 0.5, 0];
  for (const [i, typist] of TYPISTS.entries()) {
    if (i === 0) go(plan.stands[typist]);
    night.hold(typist, 7);
    if (i < 3) go(plan.stands[TYPISTS[i + 1]!]);
  }
  night.waitUntil(({ doneSince }) => doneSince !== null, 30);
  go(plan.visitor);
}

describe("the other office", () => {
  it("fits any office into the brief, without a word of what is written upstairs", () => {
    for (let seed = 0; seed < OFFICES; seed += 1) {
      const upstairs = imagineOffice(seed);
      const brief = writeSketch(sketchOffice(upstairs));
      expect(brief.length).toBeLessThan(LONGEST_BRIEF);
      for (const word of ["Room", "t-", "host", "project", "piece-", "Subagent"]) expect(brief).not.toContain(word);
      expect(writeSketch(readSketch(brief))).toBe(brief);
    }
  });

  it.each(Array.from({ length: OFFICES }, (_, seed) => seed))("is solved by one person alone in office %i", (seed) => {
    const plan = planFor(seed);
    const night = new Night(plan);
    solve(night, new Walker(plan));
    expect(night.shift.doneSince).not.toBeNull();
  });

  it("keeps nearly all the furniture where it stands upstairs", () => {
    const planned = Array.from({ length: OFFICES }, (_, seed) => planFor(seed));
    const kept = planned.reduce((sum, { furniture }) => sum + furniture.length, 0);
    const all = planned.reduce((sum, { office }) => sum + office.furniture.length, 0);
    expect(kept / all).toBeGreaterThan(0.75);
    for (const [seed, { furniture, office }] of planned.entries()) expect(furniture.length, `office ${seed}, ${office.length.toFixed(1)} m, ${office.furniture.length} pieces`).toBeGreaterThanOrEqual(Math.floor(office.furniture.length * 0.1));
  });

  it("has no hole in a wall of the hall that opens on nothing", () => {
    for (let seed = 0; seed < OFFICES; seed += 1) {
      const plan = planFor(seed);
      const { half, length } = plan.office;
      const { grounds } = dressShift(plan);
      const solids = [...plan.walls.map(quadOf), ...plan.buried.map(({ door, quad }): Quad => ({ ...quad, x0: door[0], x1: door[1], z0: -Infinity, z1: Infinity }))];
      const open = Array.from({ length: Math.floor(length / 0.25) }, (_, i) => i * 0.25)
        .filter((across) => across < plan.gap[0] || across > plan.gap[1])
        .flatMap((across) => [-half, half].map((out): Spot => [across, out]))
        .filter(([across, out]) => ![...solids, ...grounds.slice(2)].some(({ x0, x1, z0, z1 }) => across >= x0 && across <= x1 && out >= z0 && out <= z1));
      expect(open, `office ${seed}`).toEqual([]);
    }
  });

  it("can be solved after any mess somebody made of it", () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const plan = planFor(seed);
      const night = new Night(plan);
      const random = seeded(seed * 31 + 7);
      const things = ["+p", "-p", "+q", "+r", "-r", "+c", "-c", "+o", "-o", "+w", "+x", "+y", "+z", "-z", ...Object.values(DEEDS).filter((deed) => !["gate1", "gate2", "brink", "ticket"].includes(deed)), giveTo(0), giveTo(1), giveTo(2)];
      for (let i = 0; i < 80; i += 1) {
        night.tell(things[Math.floor(random() * things.length)]!);
        night.wait(random() * 6);
      }
      night.tell("-");
      night.wait(60);
      solve(night, new Walker(plan));
      expect(night.shift.doneSince).not.toBeNull();
    }
  });

  it("lets nobody through who has only one pair of hands", () => {
    const night = new Night(planFor(3));
    const gapless = () => night.shift;
    for (const stand of ["q", "r"] as const) night.hold(stand, 3);
    expect(gapless().secondGate).toBe(false);
    night.wait(40);
    for (const clerk of [0, 1, 2]) {
      night.waitUntil(({ urnReadyAt }) => urnReadyAt <= night.clock);
      night.tell(DEEDS.pour);
      night.wait(1);
      night.tell(giveTo(clerk));
    }
    expect(gapless().thirdGateSince).toBeNull();
  });
});
