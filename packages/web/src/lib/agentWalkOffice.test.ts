import { type OfficeLayout, buildOfficeColliders, buildOfficeNavGrid } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { findChairSpot, findSpotBesideChair } from "./agentRide3d.ts";
import { NO_DETOUR, type WalkPoint, type Walker, findWalkRoute, getWalkerLimbs, stepWalk } from "./agentWalk3d.ts";
import { resolveCircleCollisions } from "./collisions.ts";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { createMap, createMapOfRooms } from "./physics/testing/officeMap.ts";

const DT = 1 / 60;
const BODY_RADIUS = 8;
const LONGEST_HOP = 1.6;
const CHAIR_HALF_WIDTH = 0.6;

function findChairs(layout: OfficeLayout): WalkPoint[] {
  return layout.rooms.flatMap((room) =>
    layout.zones
      .filter((zone) => zone.roomId === room.id && (zone.kind === "main_desk" || zone.kind === "cubicle"))
      .map((zone) => findChairSpot(room, zone)),
  );
}

function createWalker(waypoints: readonly WalkPoint[], i: number): Walker {
  const mesh = new THREE.Group();
  mesh.position.set(waypoints[0]!.x, 0, waypoints[0]!.z);
  return {
    ...getWalkerLimbs(mesh),
    mesh,
    waypoints,
    waypointIdx: 0,
    speed: 4.4 + (i % 4) * 0.2,
    pace: 0,
    yaw: 0,
    detour: NO_DETOUR,
  };
}

function walkAll(layout: OfficeLayout, walkers: readonly Walker[]): void {
  const colliders = buildOfficeColliders(layout, []);
  const active = new Set(walkers);
  const previous = new THREE.Vector3();
  let topSpeedShare = 0;
  let deepest = { inside: 0, x: 0, y: 0 };
  for (let time = 0; active.size > 0; time += DT) {
    if (time > 90) throw new Error(`${active.size} agents never arrived`);
    for (const walker of active) {
      const { position } = walker.mesh;
      previous.copy(position);
      if (stepWalk(walker, walker.waypoints.at(-1)!, { walkers, people: [], isFree: () => true, stepAside: () => NO_DETOUR }, DT)) active.delete(walker);
      topSpeedShare = Math.max(topSpeedShare, previous.distanceTo(position) / DT / walker.speed);
      const x = toLayoutX(position.x);
      const y = toLayoutY(position.z);
      const free = resolveCircleCollisions(x, y, BODY_RADIUS, colliders);
      const inside = Math.hypot(free.x - x, free.y - y);
      if (inside > deepest.inside) deepest = { inside, x, y };
    }
  }
  expect(topSpeedShare).toBeLessThan(1.01);
  expect(deepest.inside, `inside a wall or a desk at ${deepest.x}, ${deepest.y}`).toBeLessThan(0.5);
}

describe("agents walking through a real office", () => {
  const maps = [
    ["1 room", createMap(1, 3)],
    ["4 rooms", createMap(4, 3)],
    ["15 rooms", createMap(15, 5)],
    ["rooms of 15, 25 and 40 subagents", createMapOfRooms([15, 25, 40])],
  ] as const;

  it.each(maps)("reach every desk and leave it at a steady pace without touching walls or furniture: %s", (_, layout) => {
    const navGrid = buildOfficeNavGrid(layout, [], { includeExterior: true });
    const { hallwayRect } = layout;
    const kerb = {
      x: toWorldX(hallwayRect.x) - 6,
      z: toWorldZ(hallwayRect.y + hallwayRect.h / 2),
    };
    const chairs = findChairs(layout);
    const arrivals = chairs.map((chair, i) => {
      const start = { x: kerb.x + (i % 3) * 0.8, z: kerb.z + ((i % 6) - 2.5) };
      return createWalker(findWalkRoute(navGrid, start, findSpotBesideChair(chair, start)), i);
    });
    walkAll(layout, arrivals);
    for (const [i, { mesh }] of arrivals.entries()) {
      const { x, z } = chairs[i]!;
      expect(Math.hypot(mesh.position.x - x, mesh.position.z - z)).toBeLessThan(LONGEST_HOP);
      expect(Math.abs(mesh.position.x - x), "through the back of the chair").toBeGreaterThan(CHAIR_HALF_WIDTH);
    }

    const departures = chairs.map((chair, i) =>
      createWalker(findWalkRoute(navGrid, findSpotBesideChair(chair, kerb), kerb), i),
    );
    for (const [i, { mesh }] of departures.entries()) {
      const { x, z } = chairs[i]!;
      expect(Math.hypot(mesh.position.x - x, mesh.position.z - z)).toBeLessThan(LONGEST_HOP);
      expect(Math.abs(mesh.position.x - x), "through the back of the chair").toBeGreaterThan(CHAIR_HALF_WIDTH);
    }
    walkAll(layout, departures);
  });
});
