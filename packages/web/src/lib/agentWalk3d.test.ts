import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { NO_DETOUR, type WalkPoint, type Walker, getWalkerLimbs, stepWalk } from "./agentWalk3d.ts";

const DT = 1 / 60;

function createWalker(start: WalkPoint, waypoints: readonly WalkPoint[], speed = 4.4): Walker {
  const mesh = new THREE.Group();
  mesh.position.set(start.x, 0, start.z);
  return { ...getWalkerLimbs(mesh), mesh, waypoints, waypointIdx: 0, speed, pace: 0, yaw: 0, detour: NO_DETOUR };
}

function walkAll(
  walkers: readonly Walker[],
  onStep: () => void = () => {},
  people: readonly WalkPoint[] = [],
  isFree: (x: number, z: number) => boolean = () => true,
): number {
  const arrived = new Set<Walker>();
  for (let time = 0; time < 120; time += DT) {
    for (const walker of walkers) {
      if (!arrived.has(walker) && stepWalk(walker, walker.waypoints.at(-1)!, { walkers, people, isFree, stepAside: () => NO_DETOUR }, DT)) arrived.add(walker);
    }
    onStep();
    if (arrived.size === walkers.length) return time;
  }
  throw new Error("somebody never arrived");
}

describe("walking agents", () => {
  it("speed up, slow down and turn gradually, never faster than they should", () => {
    const route = [
      { x: 6, z: 0 },
      { x: 6.1, z: 0.1 },
      { x: 6, z: 8 },
      { x: -4, z: 8 },
    ];
    const walker = createWalker({ x: 0, z: 0 }, route);
    const previous = walker.mesh.position.clone();
    let previousPace = 0;
    let previousYaw = 0;
    walkAll([walker], () => {
      const pace = previous.distanceTo(walker.mesh.position) / DT;
      expect(pace).toBeLessThan(walker.speed + 0.01);
      expect(walker.pace - previousPace).toBeLessThan(0.2);
      expect(Math.abs(walker.yaw - previousYaw)).toBeLessThan(0.13);
      previous.copy(walker.mesh.position);
      previousPace = walker.pace;
      previousYaw = walker.yaw;
    });
    expect(walker.mesh.position).toMatchObject({ x: -4, z: 8 });
  });

  it("stay exactly on the planned route, which already avoids walls and furniture", () => {
    const walker = createWalker({ x: 0, z: 0 }, [{ x: 5, z: 0 }, { x: 5, z: 5 }]);
    walkAll([walker], () => {
      const { x, z } = walker.mesh.position;
      expect(Math.min(Math.abs(z), Math.abs(x - 5))).toBeLessThan(1e-6);
    });
  });

  it("queue behind each other through the same door instead of merging into one", () => {
    const door = { x: 0, z: 10 };
    const walkers = Array.from({ length: 8 }, (_, i) =>
      createWalker({ x: (i % 4) * 1.1 - 1.6, z: Math.floor(i / 4) * -1.1 }, [door, { x: 0, z: 22 + i * 1.3 }], 4 + (i % 3) * 0.4),
    );
    let closest = Infinity;
    walkAll(walkers, () => {
      const moving = walkers.filter(({ pace, mesh }) => pace > 0 && mesh.position.z > 10);
      for (const [i, a] of moving.entries()) {
        for (const b of moving.slice(i + 1)) closest = Math.min(closest, a.mesh.position.distanceTo(b.mesh.position));
      }
    });
    expect(closest).toBeGreaterThan(0.6);
  });

  it("fall into line when their ways merge from the side", () => {
    const merge = { x: 0, z: 6 };
    const walkers = [-1, 1].flatMap((side) =>
      [0, 1.2, 2.4].map((back) =>
        createWalker({ x: side * (5 + back), z: 3 }, [merge, { x: 0, z: 24 + back + side * 0.6 }]),
      ),
    );
    let closest = Infinity;
    walkAll(walkers, () => {
      const inLine = walkers.filter(({ mesh, pace }) => pace > 0 && mesh.position.z > 8);
      for (const [i, a] of inLine.entries()) {
        for (const b of inLine.slice(i + 1)) closest = Math.min(closest, a.mesh.position.distanceTo(b.mesh.position));
      }
    });
    expect(closest).toBeGreaterThan(0.6);
  });

  it("pass each other when they walk in opposite directions and never block one another", () => {
    const there = createWalker({ x: 0, z: 0 }, [{ x: 0, z: 12 }]);
    const back = createWalker({ x: 0, z: 12 }, [{ x: 0, z: 0 }]);
    expect(walkAll([there, back])).toBeLessThan(12 / 4.4 + 1.5);
  });

  it.each([0, 0.3, -0.6])("walk around somebody standing %f beside their route and come back to it", (beside) => {
    const person = { x: beside, z: 8 };
    const walker = createWalker({ x: 0, z: 0 }, [{ x: 0, z: 16 }]);
    const previous = walker.mesh.position.clone();
    let closest = Infinity;
    walkAll(
      [walker],
      () => {
        const { position } = walker.mesh;
        closest = Math.min(closest, Math.hypot(position.x - person.x, position.z - person.z));
        expect(position.distanceTo(previous) / DT).toBeLessThan(walker.speed + 0.01);
        previous.copy(position);
      },
      [person],
    );
    expect(closest).toBeGreaterThan(0.8);
    expect(walker.mesh.position.x).toBeCloseTo(0);
  });

  it("pass on the free side of somebody standing by a wall", () => {
    const walker = createWalker({ x: 0, z: 0 }, [{ x: 0, z: 16 }]);
    let furthest = 0;
    walkAll(
      [walker],
      () => {
        furthest = Math.max(furthest, walker.mesh.position.x);
      },
      [{ x: 0.2, z: 8 }],
      (x) => x > -0.4,
    );
    expect(furthest).toBeGreaterThan(1);
  });

  it("find a way through a loose group without walking into anybody", () => {
    const people = [
      { x: 0, z: 8 },
      { x: 1.5, z: 9.2 },
      { x: -0.4, z: 13 },
    ];
    const walker = createWalker({ x: 0, z: 0 }, [{ x: 0, z: 20 }]);
    let closest = Infinity;
    walkAll(
      [walker],
      () => {
        const { x, z } = walker.mesh.position;
        closest = Math.min(closest, ...people.map((person) => Math.hypot(x - person.x, z - person.z)));
      },
      people,
    );
    expect(closest).toBeGreaterThan(0.75);
  });

  it("do not twitch when somebody runs across their way", () => {
    const person = { x: -6, z: 8 };
    const walker = createWalker({ x: 0, z: 0 }, [{ x: 0, z: 16 }]);
    const previous = walker.mesh.position.clone();
    walkAll(
      [walker],
      () => {
        person.x += 5 * DT;
        expect(walker.mesh.position.distanceTo(previous) / DT).toBeLessThan(walker.speed + 0.01);
        previous.copy(walker.mesh.position);
      },
      [person],
    );
  });
});
