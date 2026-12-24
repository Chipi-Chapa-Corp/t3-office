import type { OfficeZone } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { findZoneAtPoint } from "../../../server/src/layout.ts";
import { type BuiltOfficeWorld, buildOfficeWorld3D, toWorldX, toWorldZ } from "./office3dBuilder.ts";
import { createMap } from "./physics/testing/officeMap.ts";
import { stubBrowser } from "./physics/testing/realModels.ts";

const DOWN = new THREE.Vector3(0, -1, 0);
const ABOVE_CARPETS = 0.05;
const FRAME_INSET = 2;

interface Spot {
  readonly x: number;
  readonly y: number;
}

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

const layout = createMap(3, 2);
const room = layout.rooms.find(({ cubicleZoneIds }) => cubicleZoneIds.length > 1)!;
const findZone = (id: string) => layout.zones.find((zone) => zone.id === id)!;
const desk = findZone(room.mainDeskZoneId);
const [cubicle, otherCubicle] = room.cubicleZoneIds.map(findZone) as [OfficeZone, OfficeZone];
const intoRoom = Math.sign(room.rect.y + room.rect.h / 2 - desk.agentSeat!.y);
const besideAgent = ({ agentSeat }: OfficeZone): Spot => ({ x: agentSeat!.x + 25, y: agentSeat!.y + intoRoom * 30 });
const doorway: Spot = { x: room.rect.x + room.rect.w / 2, y: room.doorRect.y + room.doorRect.h / 2 - intoRoom * 30 };
const endOfDeskZone: Spot = { x: desk.rect.x + desk.rect.w - 10, y: besideAgent(desk).y };

function isShown(object: THREE.Object3D | null): boolean {
  return object === null || (object.visible && isShown(object.parent));
}

function floorGlow({ root }: BuiltOfficeWorld, { rect }: OfficeZone): number {
  root.updateMatrixWorld(true);
  const frame = new THREE.Vector3(toWorldX(rect.x + FRAME_INSET), ABOVE_CARPETS, toWorldZ(rect.y + rect.h / 2));
  return new THREE.Raycaster(frame, DOWN)
    .intersectObject(root)
    .map(({ object }) => object)
    .filter((object): object is THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => object instanceof THREE.Mesh && object.material instanceof THREE.MeshBasicMaterial && isShown(object))
    .reduce((sum, { material }) => sum + material.opacity, 0);
}

function visit(world: BuiltOfficeWorld, { x, y }: Spot): void {
  world.highlightDesk(findZoneAtPoint(layout, x, y)?.id ?? null, { x: toWorldX(x), z: toWorldZ(y) }, 0);
}

describe.each([
  { state: "settled", appearing: undefined },
  { state: "just appeared", appearing: new Set(layout.zones.map(({ id }) => id)) },
])("a desk that has $state", ({ appearing }) => {
  const enter = () => buildOfficeWorld3D(layout, 1, [], appearing);

  it.each([
    { place: "in the doorway", spot: doorway },
    { place: "at the far end of the desk zone", spot: endOfDeskZone },
  ])("stays dark while somebody is in its room $place", ({ spot }) => {
    const world = enter();
    expect(findZoneAtPoint(layout, spot.x, spot.y)!.id).toBe(desk.id);
    visit(world, spot);
    for (const zone of [desk, cubicle, otherCubicle]) expect(floorGlow(world, zone)).toBe(0);
  });

  it.each([
    { kind: "main desk", zone: desk },
    { kind: "cubicle", zone: cubicle },
  ])("lights only the $kind somebody has come up to, until they walk away", ({ zone }) => {
    const world = enter();
    visit(world, besideAgent(zone));
    for (const other of [desk, cubicle, otherCubicle]) {
      if (other === zone) expect(floorGlow(world, other)).toBeGreaterThan(0.5);
      else expect(floorGlow(world, other)).toBe(0);
    }
    visit(world, doorway);
    expect(floorGlow(world, zone)).toBe(0);
  });
});
