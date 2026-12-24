import { describe, expect, it } from "vitest";
import { flat, type FloorPiece, type FloorPlan, Floors, GROUND_FLOOR, slope, type Standing } from "./floors.ts";
import { toLocalSpot, toWorldSpot } from "./plan.ts";

const STOREY = 4;
const RUN = 6;
const FLIGHT = { x0: -1, x1: 1, z0: -8 - RUN, z1: -8 } as const;
const HOLE = { x0: -1, x1: 4, z0: -8 - RUN, z1: -6 } as const;
const CAR = { x0: 6, x1: 8, z0: -5, z1: -3 } as const;
const BELT = { x0: -6, x1: -4, z0: -12, z1: -2 } as const;
const RISES_FOR = 10;

const PIECES = {
  below: flat({ x0: -10, x1: 10, z0: -20, z1: 0 }, 0.05),
  flight: { ...slope(FLIGHT, STOREY - 0.2, 0.2), treads: 20 },
  behind: flat({ x0: -10, x1: 10, z0: -20, z1: HOLE.z0 }, STOREY),
  left: flat({ x0: -10, x1: HOLE.x0, z0: HOLE.z0, z1: 0 }, STOREY),
  right: flat({ x0: HOLE.x1, x1: CAR.x0, z0: HOLE.z0, z1: 0 }, STOREY),
  front: flat({ x0: HOLE.x0, x1: HOLE.x1, z0: HOLE.z1, z1: 0 }, STOREY),
  car: { ...flat(CAR, 0.05), lift: (clock) => Math.min(1, clock / RISES_FOR) * (STOREY - 0.05) },
  belt: { ...flat(BELT, 0.1), drift: () => ({ across: 0, out: 0.5 }) },
} satisfies Record<string, FloorPiece>;

type Name = keyof typeof PIECES;
const NAMES = Object.keys(PIECES) as Name[];
const numberOf = (name: Name) => NAMES.indexOf(name) + 1;

describe.each([0, 0.7, Math.PI / 2, -2.4])("a house of two storeys turned by %f", (rotY) => {
  const plan: FloorPlan = { x: 30, y: -0.3, z: -12, rotY, pits: [], pieces: Object.values(PIECES) };
  const floors = new Floors([plan], () => -0.3);
  const at = (across: number, out: number, name: Name | null): Standing => ({ ...toWorldSpot(plan, across, out), floor: name ? numberOf(name) : GROUND_FLOOR });
  const walk = (from: Standing, across: number, out: number, clock = 0) => floors.walk(from, toWorldSpot(plan, across, out), clock);
  const nameOf = ({ floor }: Standing) => NAMES[floor - 1] ?? "street";
  const localOf = ({ x, z }: Standing) => toLocalSpot(plan, x, z);

  it("lets you in from the street and out again", () => {
    const inside = walk(at(3, 2, null), 3, -2);
    expect(nameOf(inside)).toBe("below");
    expect(floors.levelOf(inside, 0)).toBeCloseTo(-0.25);
    expect(nameOf(walk(inside, 3, 2))).toBe("street");
  });

  it("climbs the flight tread by tread, however long one frame takes", () => {
    let climbing = walk(at(0, -5, "below"), 0, -8.1);
    const levels = [floors.levelOf(climbing, 0)];
    for (let out = -8.2; out > -15; out -= 0.1) {
      climbing = walk(climbing, 0, out);
      levels.push(floors.levelOf(climbing, 0));
    }
    expect(nameOf(climbing)).toBe("behind");
    expect(Math.max(...levels.slice(1).map((level, i) => level - levels[i]!))).toBeLessThan(0.25);
    expect(nameOf(walk(at(0, -5, "below"), 0, -15))).toBe("behind");
    expect(nameOf(walk(climbing, 0, -5))).toBe("below");
  });

  it("keeps you out of the hole and slides you along its edge", () => {
    const { across, out } = localOf(walk(at(2, -3, "front"), 3, -9));
    expect(out).toBeGreaterThan(HOLE.z1);
    expect(across).toBeCloseTo(3, 1);
  });

  it("holds your feet back from an edge, not just your middle", () => {
    expect(localOf(walk(at(2, -3, "front"), 2, -9)).out).toBeGreaterThan(HOLE.z1 + 0.15);
  });

  it("does not let you walk into the underside of the flight", () => {
    const { across } = localOf(walk(at(-3, -11, "below"), 0, -11));
    expect(across).toBeLessThan(FLIGHT.x0);
    expect(nameOf(walk(at(-3, -13.8, "below"), 0, -13.8))).toBe("below");
  });

  it("shuts the shaft while the car is away", () => {
    expect(nameOf(walk(at(5, -4, "right"), 7, -4, 0))).toBe("right");
    expect(nameOf(walk(at(5, -4, "right"), 7, -4, RISES_FOR))).toBe("car");
  });

  it("carries you up with the car, also when nobody looked for a minute", () => {
    const aboard = walk(at(5, -4, "below"), 7, -4, 0);
    expect(nameOf(aboard)).toBe("car");
    expect(floors.riseOf(aboard, RISES_FOR / 2)).toBeCloseTo(STOREY / 2, 1);
    expect(floors.riseOf(aboard, 60)).toBeCloseTo(STOREY);
    expect(nameOf(walk(aboard, 5, -4, 60))).toBe("right");
    expect(nameOf(walk(aboard, 5, -4, RISES_FOR / 2))).toBe("car");
  });

  it("carries you along on the belt and nowhere else", () => {
    const drift = floors.driftOf(at(-5, -6, "belt"), 0);
    const { across, out } = toLocalSpot({ x: 0, z: 0, rotY }, drift.x, drift.z);
    expect(across).toBeCloseTo(0);
    expect(out).toBeCloseTo(0.5);
    expect(floors.driftOf(at(0, -3, "below"), 0)).toEqual({ x: 0, z: 0 });
  });

  it("finds the floor under a height, not the highest one", () => {
    const { x, z } = at(-8, -5, null);
    const standsAt = (y: number) => floors.under(x, y, z, 0).y;
    expect(standsAt(1)).toBeCloseTo(-0.25);
    expect(standsAt(3.5)).toBeCloseTo(3.7);
    expect(standsAt(5)).toBeCloseTo(3.7);
  });

  it("knows how high somebody else stands from the number of the piece, a little beside it too", () => {
    const { x, z } = at(-9.98, -19.98, null);
    const rounded = { x: Math.round(x / 0.04) * 0.04, z: Math.round(z / 0.04) * 0.04, floor: numberOf("behind") };
    expect(floors.riseOf(rounded, 0)).toBeCloseTo(STOREY);
    expect(floors.riseOf(at(-10.5, -20.4, "behind"), 0)).toBeCloseTo(STOREY);
    expect(floors.levelOf({ ...rounded, x: x + 200 }, 0)).toBeCloseTo(-0.3);
  });

  it("never drops anybody, wherever they run", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let runner = at(3, 2, null);
    let level = floors.levelOf(runner, 0);
    const visited = new Set<string>();
    for (let i = 0; i < 1500; i += 1) {
      const [across, out] = [random() * 22 - 11, random() * 22 - 21];
      const start = localOf(runner);
      const share = Math.min(1, 0.22 / Math.hypot(across - start.across, out - start.out));
      for (let step = 0; step < 40; step += 1) {
        const here = localOf(runner);
        const next = walk(runner, here.across + (across - start.across) * share, here.out + (out - start.out) * share, 0);
        const nextLevel = floors.levelOf(next, 0);
        expect(Math.abs(nextLevel - level)).toBeLessThan(0.5);
        [runner, level] = [next, nextLevel];
        visited.add(nameOf(runner));
      }
    }
    expect([...visited]).toEqual(expect.arrayContaining(["street", "below", "flight", "behind", "left", "right", "front"]));
  }, 60_000);
});

describe("a pit in the street", () => {
  const plan: FloorPlan = { x: 0, y: 0, z: 0, rotY: 0, pits: [{ x0: 0, x1: 2, z0: -4, z1: 0 }], pieces: [slope({ x0: 0, x1: 2, z0: -4, z1: 0 }, -2, 0), flat({ x0: -5, x1: 0, z0: -8, z1: -3 }, -2)] };
  const floors = new Floors([plan], () => 0);

  it("leads down the ramp and into the room below the street", () => {
    const down = floors.walk({ x: 1, z: 1, floor: GROUND_FLOOR }, { x: 1, z: -3.8 }, 0);
    const room = floors.walk(down, { x: -2, z: -3.8 }, 0);
    expect(floors.levelOf(room, 0)).toBeCloseTo(-2);
  });

  it("leaves the street above the room alone", () => {
    const above = floors.walk({ x: -7, z: -5, floor: GROUND_FLOOR }, { x: -2, z: -5 }, 0);
    expect(floors.levelOf(above, 0)).toBe(0);
  });

  it("does not let you fall in from the side", () => {
    expect(floors.walk({ x: 3, z: -3, floor: GROUND_FLOOR }, { x: 1, z: -3 }, 0).x).toBeGreaterThan(2);
  });

  it("puts somebody who arrives without a floor onto the one that is there", () => {
    const arrived = floors.walk({ x: 1, z: -3, floor: GROUND_FLOOR }, { x: 1, z: -2.9 }, 0);
    expect(floors.levelOf(arrived, 0)).toBeCloseTo(-1.45, 1);
  });
});
