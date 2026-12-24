import { type Meeting, type PlacedFurniture, type RobotCall, buildOfficeColliders, buildOfficeNavGrid, getSeatSlots } from "@t3-office/protocol";
import * as THREE from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { type WalkPoint, findWalkRoute } from "./agentWalk3d.ts";
import { resolveCircleCollisions } from "./collisions.ts";
import { preloadOfficeModels } from "./modelLoader.ts";
import { type BuiltOfficeWorld, buildOfficeWorld3D, toLayoutX, toLayoutY, toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { createMap } from "./physics/testing/officeMap.ts";
import { stubBrowser } from "./physics/testing/realModels.ts";
import { listErrands } from "./robotErrands.ts";
import { RobotVisits } from "./robotVisits.ts";

const FRAME = 1 / 60;
const BODY_RADIUS = 8;
const layout = createMap(3, 1);
const colliders = buildOfficeColliders(layout, []);
const navGrid = buildOfficeNavGrid(layout);
const { hallwayRect: hall } = layout;
const spot = { x: hall.x + hall.w / 2, y: hall.y + hall.h / 2 };
const person: WalkPoint = { x: toWorldX(spot.x + 38), z: toWorldZ(spot.y) };

const table: PlacedFurniture = { id: "table", kind: "meeting_table", ...spot, rotation: 0.3, lit: true };

describe("a robot that comes over", () => {
  let world: BuiltOfficeWorld;
  let visits: RobotVisits;
  let calls: RobotCall[];
  let meetings: Meeting[];
  let now: number;
  let zoneId: string;

  beforeAll(async () => {
    stubBrowser();
    await preloadOfficeModels();
  });

  const start = (since: number) => {
    now = 1_000_000;
    world = buildOfficeWorld3D(layout);
    visits = new RobotVisits(new THREE.Group());
    zoneId = layout.rooms[1]!.mainDeskZoneId;
    calls = [{ zoneId, personId: "owner", visit: { ...spot, since: now + since } }];
    meetings = [];
    const { worker } = world.agentRigByZoneId.get(zoneId)!;
    for (let time = 0; time < 4; time += FRAME) worker!.step(FRAME, "calling", 1);
  };

  const step = () => {
    now += FRAME * 1000;
    visits.step(listErrands(calls, meetings, [table], () => person), {
      surroundings: { walkers: visits.walkers, people: [person], isFree: () => true, stepAside: () => ({ x: 0, z: 0 }) },
      now,
      rigOf: (id) => world.agentRigByZoneId.get(id) ?? null,
      isElsewhere: () => false,
      findRoute: (from, to) => findWalkRoute(navGrid, from, to),
      floorAt: () => 0,
    }, FRAME);
  };

  const run = (seconds: number, check: (mesh: THREE.Object3D) => void = () => {}) => {
    for (let time = 0; time < seconds; time += FRAME) {
      step();
      const [visitor] = visits.walkers;
      if (visitor) check(visitor.mesh);
    }
  };

  const expectAtSpot = () => {
    const at = visits.positionOf(zoneId)!;
    expect(Math.hypot(at.x - toWorldX(spot.x), at.z - toWorldZ(spot.y))).toBeLessThan(0.05);
  };

  it("walks to the person without a jump or a wall in between, turns to them, and sits down again", () => {
    start(0);
    const before = new THREE.Vector3();
    let isFirst = true;
    const check = (mesh: THREE.Object3D) => {
      if (!isFirst) expect(mesh.position.distanceTo(before)).toBeLessThan(0.12);
      isFirst = false;
      before.copy(mesh.position);
      if (visits.walkers[0]!.pace === 0) return;
      const [x, y] = [toLayoutX(mesh.position.x), toLayoutY(mesh.position.z)];
      const free = resolveCircleCollisions(x, y, BODY_RADIUS, colliders);
      expect(Math.hypot(free.x - x, free.y - y)).toBeLessThan(0.5);
    };
    run(25, check);
    expectAtSpot();
    const { mesh } = visits.walkers[0]!;
    const towards = new THREE.Vector3(person.x - mesh.position.x, 0, person.z - mesh.position.z).normalize();
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion).dot(towards)).toBeGreaterThan(0.98);
    expect(world.agentRigByZoneId.get(zoneId)!.root.visible).toBe(false);

    calls = [{ ...calls[0]!, visit: null }];
    run(25, check);
    expect(visits.isAway(zoneId)).toBe(false);
    expect(world.agentRigByZoneId.get(zoneId)!.root.visible).toBe(true);
  });

  it("goes home when the question is answered on the way", () => {
    start(0);
    run(2);
    expect(visits.isAway(zoneId)).toBe(true);
    calls = [];
    run(20);
    expect(visits.isAway(zoneId)).toBe(false);
  });

  it("already stands beside the person for somebody who joins later", () => {
    start(-60_000);
    run(0.1);
    expectAtSpot();
  });

  it("sits down on its chair at a meeting and goes home when dismissed", () => {
    start(0);
    calls = [];
    const [seat] = getSeatSlots(table);
    const place = { x: spot.x + (seat!.x - spot.x) * 2, y: spot.y + (seat!.y - spot.y) * 2, seatSlot: 0 };
    const robot = { hostId: "host", threadId: "thread", zoneId, name: "Robot", place, state: "listening" as const };
    const meeting = { id: "meeting", topic: "", convenerId: "", tableId: "table", since: now, isTalking: false, robots: [robot], messages: [], minutes: null };
    meetings = [meeting];
    const before = new THREE.Vector3();
    const check = (mesh: THREE.Object3D) => {
      if (before.lengthSq() > 0) expect(mesh.position.distanceTo(before)).toBeLessThan(0.16);
      before.copy(mesh.position);
    };
    run(25, check);
    const { mesh } = visits.walkers[0]!;
    expect(Math.hypot(mesh.position.x - toWorldX(seat!.x), mesh.position.z - toWorldZ(seat!.y))).toBeLessThan(0.01);
    expect(new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion).dot(new THREE.Vector3(spot.x - seat!.x, 0, spot.y - seat!.y).normalize())).toBeGreaterThan(0.98);

    meetings = [{ ...meeting, robots: [{ ...robot, state: "busy" }] }];
    run(25, check);
    expect(visits.isAway(zoneId)).toBe(false);
  });

  it("leaves a desk where it is still typing", () => {
    start(0);
    const { worker } = world.agentRigByZoneId.get(zoneId)!;
    for (let time = 0; time < 4; time += FRAME) worker!.step(FRAME, "typing", 0);
    run(1);
    expect(visits.isAway(zoneId)).toBe(false);
    expect(visits.goalOf(zoneId)).toEqual({ x: toWorldX(spot.x), z: toWorldZ(spot.y) });
    for (let time = 0; time < 4; time += FRAME) worker!.step(FRAME, "listening", 1);
    run(1);
    expect(visits.isAway(zoneId)).toBe(true);
  });

  it("follows when the person moves on", () => {
    start(-60_000);
    run(0.1);
    const next = { x: spot.x - 150, y: spot.y };
    calls = [{ ...calls[0]!, visit: { ...next, since: now } }];
    run(12);
    const at = visits.positionOf(zoneId)!;
    expect(Math.hypot(at.x - toWorldX(next.x), at.z - toWorldZ(next.y))).toBeLessThan(0.05);
  });
});
