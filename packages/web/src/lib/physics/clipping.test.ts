import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { CHAIR_ROLL_BACK, planJanitorRoom, planWorkstation, type PlacedObject } from "@t3-office/protocol";
import { type Sitter, findSpotBesideChair, leaveChair, readBodyPose, stepDeskHop } from "../agentRide3d.ts";
import { NO_DETOUR, getWalkerLimbs } from "../agentWalk3d.ts";
import type { DeskActivity } from "../deskWorker3d.ts";
import { cloneModel, loadModel, type ModelKey } from "../modelLoader.ts";
import { type AnimatedAgentRig, buildOfficeWorld3D, createDepartingAgentMesh, getRigChair } from "../office3dBuilder.ts";
import { createMap } from "./testing/officeMap.ts";
import { stubBrowser } from "./testing/realModels.ts";
import { columnsOf, measureContact } from "./testing/solidColumns.ts";

const LITRE = 0.001;
const CUSHION_GIVE = 0.06;
const MAP = createMap(3, 3);
const DESKS = ["main_desk", "cubicle"] as const;
const ACTIVITIES: readonly DeskActivity[] = ["typing", "waiting", "failed", "resting", "listening"];

beforeAll(async () => {
  stubBrowser();
  const models: readonly ModelKey[] = ["agent-claude", "desk", "ergo-chair", ...planJanitorRoom(MAP).map(({ model }) => model)];
  await Promise.all(models.map((model) => loadModel(model)));
});
afterAll(() => {
  vi.unstubAllGlobals();
});

function place({ model, x, y, z, sx, sy, sz, rotY }: PlacedObject<ModelKey>): THREE.Object3D {
  const object = cloneModel(model)!;
  object.position.set(x, y, z);
  object.scale.set(sx, sy, sz);
  object.rotation.y = rotY;
  return object;
}

function sitAt(kind: (typeof DESKS)[number]): {
  readonly rig: AnimatedAgentRig;
  readonly drawChair: () => THREE.Object3D;
  readonly desk: THREE.Object3D;
} {
  const zone = MAP.zones.find((candidate) => candidate.kind === kind)!;
  const rig = buildOfficeWorld3D(MAP).agentRigByZoneId.get(zone.id)!;
  const { desk } = planWorkstation(zone, rig.baseRotY === 0);
  const drawChair = () => {
    const { x, z, sx, rotY } = getRigChair(rig);
    const chair = place({ model: "ergo-chair", x, y: 0, z, sx, sy: sx, sz: sx, rotY: rig.baseRotY });
    const seat = chair.getObjectByName("SeatPivot")!;
    seat.position.y = rig.seatLift + rig.worker!.bounce / rig.chairScale;
    seat.rotation.y = rotY - rig.baseRotY;
    return chair;
  };
  return { rig, drawChair, desk: place(desk) };
}

describe.each(DESKS)("an agent at a %s", (kind) => {
  it.each(ACTIVITIES)("rests on the chair while %s and keeps out of the desk", (activity) => {
    const { rig, drawChair, desk } = sitAt(kind);
    const worker = rig.worker!;
    for (let frame = 0; frame < 240; frame += 1) worker.step(1 / 60, activity, 0.8);
    rig.stationGroup.updateWorldMatrix(true, true);
    const agent = columnsOf(rig.root);
    const onChair = measureContact(agent, columnsOf(drawChair()));
    expect(onChair.deepest).toBeLessThan(CUSHION_GIVE);
    expect(onChair.gapAbove).toBeLessThan(0.01);
    expect(measureContact(agent, columnsOf(desk)).overlapVolume).toBeLessThan(LITRE);
  });

  it("hops between the chair and the floor without touching the desk or the armrests", () => {
    const { rig, drawChair, desk } = sitAt(kind);
    const walker = createDepartingAgentMesh("claude", kind === "main_desk");
    const sitter: Sitter = {
      ...getWalkerLimbs(walker),
      mesh: walker,
      boarding: { phase: "atDesk" },
      waypoints: [],
      waypointIdx: 0,
      speed: 4,
      pace: 0,
      detour: NO_DETOUR,
      yaw: 0,
    };
    const beside = findSpotBesideChair({ x: rig.worldX, z: rig.worldZ + rig.scootDir * CHAIR_ROLL_BACK }, { x: rig.worldX + 5, z: 0 });
    leaveChair(sitter, readBodyPose(walker), rig, new THREE.Vector3(beside.x, 0, beside.z));
    const obstacles = [columnsOf(drawChair()), columnsOf(desk)];
    for (let hasLanded = false; !hasLanded; ) {
      const body = columnsOf(walker);
      for (const obstacle of obstacles) expect(measureContact(body, obstacle).deepest).toBeLessThan(CUSHION_GIVE);
      hasLanded = stepDeskHop(sitter, 1 / 30);
    }
    expect(walker.position.y).toBeCloseTo(0, 5);
  });
});

it("keeps the furniture of the janitor room apart", () => {
  const objects = planJanitorRoom(MAP).map((object) => ({ name: object.model, columns: columnsOf(place(object)) }));
  const clipping = objects.flatMap((a, i) =>
    objects
      .slice(i + 1)
      .filter((b) => measureContact(a.columns, b.columns).overlapVolume > LITRE)
      .map((b) => `${a.name} and ${b.name}`),
  );
  expect(clipping).toEqual([]);
});
