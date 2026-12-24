import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { ThingSpot } from "@t3-office/protocol";
import { PHOTO } from "./kinds/photo.ts";
import type { LeaningWorld } from "./leaning.ts";
import { seekPin } from "./pinning.ts";
import { matrixOf } from "./spots.ts";
import { Surface } from "./surface.ts";

const WALL = 1.1;

type Box = readonly [size: THREE.Vector3Tuple, at: THREE.Vector3Tuple, yaw?: number];

function roomWith(...boxes: readonly Box[]): LeaningWorld {
  const root = new THREE.Group();
  for (const [size, at, yaw = 0] of boxes) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
    mesh.position.set(...at);
    mesh.rotation.y = yaw;
    root.add(mesh);
  }
  return worldOf(root);
}

function officeWith(...boxes: readonly Box[]): LeaningWorld {
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), boxes.length);
  boxes.forEach(([size, at], i) => walls.setMatrixAt(i, new THREE.Matrix4().makeScale(...size).setPosition(...at)));
  return worldOf(new THREE.Group().add(walls));
}

function worldOf(root: THREE.Group): LeaningWorld {
  root.updateMatrixWorld();
  return {
    rise: 0, colliders: [], supports: [], obstaclesNear: () => [], groundAt: () => 0,
    surfaceIn: (around) => new Surface([root], around, new Set()),
    *outlineOf() {
      return null;
    },
  };
}

function pin(world: LeaningWorld, pinned: readonly ThingSpot[] = [], yaw = 0): ThingSpot | null {
  const search = seekPin({ x: 0, z: 0, yaw }, pinned, world);
  let step = search.next();
  while (!step.done) step = search.next();
  return step.value;
}

const along = (spot: ThingSpot, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).transformDirection(matrixOf(spot));
const wall = [[6, 3, 0.2], [0, 1.5, WALL + 0.1]] as const;

describe("a photo on a wall", () => {
  it("hangs flat on it at eye level, the picture towards the room and nearly upright", () => {
    const spot = pin(roomWith([[...wall[0]], [...wall[1]]]))!;
    const [, y, z] = spot.at;
    expect(z + PHOTO.thickness).toBeCloseTo(WALL, 2);
    expect(Math.abs(y - 1.55)).toBeLessThan(0.05);
    expect(along(spot, 0, 1, 0).z).toBeLessThan(-0.999);
    expect(along(spot, 0, 0, -1).y).toBeGreaterThan(0.99);
  });

  it("follows a wall that is met at an angle", () => {
    const turned = pin(roomWith([[6, 3, 0.2], [0, 1.5, WALL + 0.1], 0.5]))!;
    const out = along(turned, 0, 1, 0);
    expect(Math.atan2(-out.x, -out.z)).toBeCloseTo(0.5, 1);
  });

  it("finds room beside those that hang there already, twenty in a row", () => {
    const world = roomWith([[...wall[0]], [...wall[1]]]);
    const hung: ThingSpot[] = [];
    for (let i = 0; i < 20; i += 1) hung.push(pin(world, hung)!);
    hung.forEach(({ at: [x, y] }, i) => {
      for (const { at: [otherX, otherY] } of hung.slice(i + 1)) expect(Math.abs(x - otherX) >= PHOTO.width || Math.abs(y - otherY) >= PHOTO.height).toBe(true);
    });
  });

  it("keeps clear of a shelf and a door frame on the wall", () => {
    const [shelf, frame] = [{ top: 1.65, bottom: 1.45 }, { right: 0.4 }];
    const { at: [x, y] } = pin(roomWith([[...wall[0]], [...wall[1]]], [[0.8, shelf.top - shelf.bottom, 0.15], [0, (shelf.top + shelf.bottom) / 2, WALL - 0.05]], [[0.1, 3, 0.1], [frame.right + 0.05, 1.5, WALL]]))!;
    const isBeside = Math.abs(x) - PHOTO.width / 2 > 0.4 || y - PHOTO.height / 2 > shelf.top || y + PHOTO.height / 2 < shelf.bottom;
    expect(isBeside).toBe(true);
    expect(Math.abs(x - frame.right - 0.05)).toBeGreaterThan(PHOTO.width / 2);
  });

  it("hangs on the office's own walls, which are drawn as instances of one box", () => {
    const [, y, z] = pin(officeWith([[1, 1, 1], [0, 0, -40]], [[...wall[0]], [...wall[1]]]))!.at;
    expect(z + PHOTO.thickness).toBeCloseTo(WALL, 2);
    expect(Math.abs(y - 1.55)).toBeLessThan(0.05);
  });

  it("hangs lower on a partition that ends below eye level, not on the letters above it", () => {
    const top = 1.18;
    const letters = Array.from({ length: 21 }, (_, i): Box => [[0.04, 0.8, 0.02], [(i - 10) * 0.18, top + 0.4, WALL + 0.29]]);
    const { at: [, y, z] } = pin(roomWith([[3, top, 0.1], [0, top / 2, WALL + 0.05]], [[4, 0.8, 0.1], [0, top + 0.4, WALL + 0.35]], ...letters))!;
    expect(z + PHOTO.thickness).toBeCloseTo(WALL, 2);
    expect(y + PHOTO.height / 2).toBeLessThan(top);
  });

  it("does not hang on what is out of reach, on a round pillar or in the air", () => {
    expect(pin(roomWith([[6, 3, 0.2], [0, 1.5, 2.4]]))).toBeNull();
    expect(pin(roomWith([[0.12, 3, 0.12], [0, 1.5, 0.8]]))).toBeNull();
    expect(pin(roomWith())).toBeNull();
  });
});
