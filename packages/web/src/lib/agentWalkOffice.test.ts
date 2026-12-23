import { type OfficeLayout, buildOfficeNavGrid } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { type SeatPose, findDeskSeatPose } from "./agentRide3d.ts";
import { type WalkPoint, type Walker, findWalkRoute, getWalkerLimbs, stepWalk } from "./agentWalk3d.ts";
import { buildOfficeColliders, resolveCircleCollisions } from "./collisions.ts";
import { toLayoutX, toLayoutY, toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { createMap } from "./physics/testing/officeMap.ts";

const DT = 1 / 60;
const BODY_RADIUS = 8;
const LONGEST_HOP = 1.9;

function findDesks(layout: OfficeLayout): SeatPose[] {
  return layout.rooms.flatMap((room) =>
    layout.zones
      .filter((zone) => zone.roomId === room.id && (zone.kind === "main_desk" || zone.kind === "cubicle"))
      .map((zone) => findDeskSeatPose(room, zone, 0.04)),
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
    stride: 0,
    yaw: 0,
  };
}

function walkAll(layout: OfficeLayout, walkers: readonly Walker[]): void {
  const colliders = buildOfficeColliders(layout, []);
  const active = new Set(walkers);
  const previous = new THREE.Vector3();
  for (let time = 0; active.size > 0; time += DT) {
    if (time > 90) throw new Error(`${active.size} agents never arrived`);
    for (const walker of active) {
      const { position } = walker.mesh;
      previous.copy(position);
      if (stepWalk(walker, walker.waypoints.at(-1)!, walkers, DT)) active.delete(walker);
      expect(previous.distanceTo(position) / DT).toBeLessThan(walker.speed + 0.01);
      const x = toLayoutX(position.x);
      const y = toLayoutY(position.z);
      const free = resolveCircleCollisions(x, y, BODY_RADIUS, colliders);
      expect(Math.hypot(free.x - x, free.y - y), `inside a wall or a desk at ${x}, ${y}`).toBeLessThan(0.5);
    }
  }
}

describe("agents walking through a real office", () => {
  const maps = [
    ["1 room", createMap(1, 3)],
    ["4 rooms", createMap(4, 3)],
    ["15 rooms", createMap(15, 5)],
  ] as const;

  it.each(maps)("reach every desk and leave it at a steady pace without touching walls or furniture: %s", (_, layout) => {
    const navGrid = buildOfficeNavGrid(layout, [], { includeExterior: true });
    const { hallwayRect } = layout;
    const kerb = {
      x: toWorldX(hallwayRect.x) - 6,
      z: toWorldZ(hallwayRect.y + hallwayRect.h / 2),
    };
    const desks = findDesks(layout);
    const arrivals = desks.map((desk, i) =>
      createWalker(
        findWalkRoute(navGrid, { x: kerb.x + (i % 3) * 0.8, z: kerb.z + ((i % 6) - 2.5) }, desk.position),
        i,
      ),
    );
    walkAll(layout, arrivals);
    for (const [i, { mesh }] of arrivals.entries()) {
      const { x, z } = desks[i]!.position;
      expect(Math.hypot(mesh.position.x - x, mesh.position.z - z)).toBeLessThan(LONGEST_HOP);
    }

    const departures = desks.map((desk, i) => createWalker(findWalkRoute(navGrid, desk.position, kerb), i));
    for (const [i, { mesh }] of departures.entries()) {
      const { x, z } = desks[i]!.position;
      expect(Math.hypot(mesh.position.x - x, mesh.position.z - z)).toBeLessThan(LONGEST_HOP);
    }
    walkAll(layout, departures);
  });
});
