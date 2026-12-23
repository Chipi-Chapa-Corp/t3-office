import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  CHAIR_BEHIND_SEAT,
  planJanitorRoom,
  planWorkstation,
  type OfficeZone,
  type PlacedObject,
} from "@t3-office/protocol";
import { cloneModel, loadModel, type ModelKey } from "../modelLoader.ts";
import { MAX_SWIVEL, SEATED_ARM_PITCH, TYPING_ARM_PITCH, poseAtSeat } from "../seatedAgent.ts";
import { createMap } from "./testing/officeMap.ts";
import { stubBrowser } from "./testing/realModels.ts";
import { columnsOf, measureContact } from "./testing/solidColumns.ts";

const LITRE = 0.001;
const CUSHION_GIVE = 0.06;
const AGENTS = ["agent-claude", "agent-codex", "agent-gemini", "agent-generic"] as const;
const MAP = createMap(3, 3);
const ZONES = (["main_desk", "cubicle"] as const).map((kind) => [kind, MAP.zones.find((zone) => zone.kind === kind)!] as const);

beforeAll(async () => {
  stubBrowser();
  const models: readonly ModelKey[] = [...AGENTS, "desk", "ergo-chair", ...planJanitorRoom(MAP).map(({ model }) => model)];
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

function swivelChair(zone: OfficeZone, swivel: number): THREE.Object3D {
  const { chair, seat } = planWorkstation(zone, false);
  const yaw = seat.yaw + swivel;
  return place({
    ...chair,
    x: seat.x - Math.sin(yaw) * CHAIR_BEHIND_SEAT,
    z: seat.z - Math.cos(yaw) * CHAIR_BEHIND_SEAT,
    rotY: yaw,
  });
}

const POSES = [
  { name: "typing", lean: 0.15, arms: TYPING_ARM_PITCH - 0.15, swivel: 0 },
  { name: "resting", lean: -0.03, arms: SEATED_ARM_PITCH, swivel: 0 },
  { name: "turned left", lean: 0, arms: SEATED_ARM_PITCH, swivel: MAX_SWIVEL },
  { name: "turned right", lean: 0, arms: SEATED_ARM_PITCH, swivel: -MAX_SWIVEL },
] as const;

describe.each(ZONES)("an agent at a %s", (kind, zone) => {
  const cases = AGENTS.flatMap((model) => POSES.map((pose) => ({ model, ...pose })));
  it.each(cases)("$model $name rests on the chair and touches nothing else", ({ model, lean, arms, swivel }) => {
    const root = new THREE.Group();
    root.add(cloneModel(model)!);
    root.scale.setScalar(kind === "main_desk" ? 1.12 : 0.96);
    const find = (name: string) => root.getObjectByName(name)!;
    find("LeftArmPivot").rotation.x = arms;
    find("RightArmPivot").rotation.x = arms;
    const { seat, desk } = planWorkstation(zone, false);
    const body = { root, leftLeg: find("LeftLegPivot"), rightLeg: find("RightLegPivot") };
    poseAtSeat(body, seat, { yaw: seat.yaw + swivel, lean, seatedShare: 1 });
    const agent = columnsOf(root);
    const onChair = measureContact(agent, columnsOf(swivelChair(zone, swivel)));
    expect(onChair.deepest).toBeLessThan(CUSHION_GIVE);
    expect(onChair.gapAbove).toBeLessThan(0.01);
    expect(measureContact(agent, columnsOf(place(desk))).overlapVolume).toBeLessThan(LITRE / 10);
  });

  it.each([-MAX_SWIVEL, 0, MAX_SWIVEL])("swivels the chair by %f without hitting the desk", (swivel) => {
    const desk = columnsOf(place(planWorkstation(zone, false).desk));
    expect(measureContact(columnsOf(swivelChair(zone, swivel)), desk).overlapVolume).toBeLessThan(LITRE / 10);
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
