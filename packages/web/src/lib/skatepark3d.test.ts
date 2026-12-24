import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { getSkateparkBounds, type OfficeLayout } from "@t3-office/protocol";
import { WORLD_SCALE } from "./office3dBuilder.ts";
import {
  buildSkateparkMesh,
  getSkateparkWorldRect,
  resolveSkateparkWallCollision,
  sampleSkateparkSurface,
} from "./skatepark3d.ts";

function makeLayout(): OfficeLayout {
  return {
    width: 1200,
    height: 900,
    hallwayRect: { x: 100, y: 400, w: 860, h: 130 },
    rooms: [],
    zones: [],
    quarters: [],
    newRoomDoor: {
      id: "new-room-door",
      kind: "new_room_door",
      roomId: null,
      hostId: null,
      threadId: null,
      targetThreadId: null,
      subagentId: null,
      label: "+ Connect T3",
      subtitle: null,
      status: null,
      provider: null,
      writable: false,
      accentColor: "#38bdf8",
      agentSeat: null,
      rect: { x: 1000, y: 405, w: 120, h: 120 },
    },
  };
}

describe("skatepark3d", () => {
  it("places an expanded skatepark west of the park and computes ramp, spine, rail, and solid back-wall collisions", () => {
    const layout = makeLayout();
    const bounds = getSkateparkBounds(layout);
    const worldRect = getSkateparkWorldRect(layout);
    expect(bounds.w).toBeGreaterThanOrEqual(600);
    expect(bounds.h).toBeGreaterThanOrEqual(550);
    expect(bounds.x + bounds.w).toBeLessThan(layout.hallwayRect.x - 300);
    expect(worldRect.width).toBeCloseTo(bounds.w * WORLD_SCALE, 4);
    expect(worldRect.depth).toBeCloseTo(bounds.h * WORLD_SCALE, 4);

    const insideOffice = sampleSkateparkSurface(300, 460, layout);
    expect(insideOffice.insidePlaza).toBe(false);
    expect(insideOffice.surfaceY).toBe(0);

    const megaKickerLipX = (worldRect.cx + 2.8 - 2.3) / WORLD_SCALE;
    const megaKickerCenterY = worldRect.cz / WORLD_SCALE;
    const kicker = sampleSkateparkSurface(megaKickerLipX, megaKickerCenterY, layout);
    expect(kicker.insidePlaza).toBe(true);
    expect(kicker.surfaceY).toBeGreaterThan(1.4);
    expect(kicker.isLip).toBe(true);

    const spineX = (worldRect.cx - 0.6) / WORLD_SCALE;
    const spineY = (worldRect.cz - 7.3) / WORLD_SCALE;
    const spine = sampleSkateparkSurface(spineX, spineY, layout);
    expect(spine.insidePlaza).toBe(true);
    expect(spine.surfaceY).toBeGreaterThan(1.5);
    expect(spine.isLip).toBe(true);

    const railX = (worldRect.cx - 0.4) / WORLD_SCALE;
    const railY = (worldRect.cz + 6.9) / WORLD_SCALE;
    const rail = sampleSkateparkSurface(railX, railY, layout);
    expect(rail.insidePlaza).toBe(true);
    expect(rail.isRail).toBe(true);
    expect(rail.surfaceY).toBeGreaterThan(1.3);

    const flatGroundBehindKickerX = (worldRect.cx + 2.8 - 2.8) / WORLD_SCALE;
    const intoBackWall = resolveSkateparkWallCollision(
      flatGroundBehindKickerX,
      megaKickerCenterY,
      megaKickerLipX,
      megaKickerCenterY,
      0,
      layout,
    );
    expect(intoBackWall.hitWall).toBe(true);
    expect(intoBackWall.x).toBeLessThanOrEqual(flatGroundBehindKickerX);
    expect(intoBackWall.x).toBeGreaterThan(flatGroundBehindKickerX - 10);

    const meshGroup = buildSkateparkMesh(layout);
    const slab = meshGroup.children[0] as THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
    const funbox = meshGroup.children.find((child): child is THREE.Mesh =>
      child instanceof THREE.Mesh && child.geometry.type === "BufferGeometry" &&
      child.geometry.getAttribute("position").count === 30);
    expect(funbox?.geometry.getAttribute("uv").count).toBe(30);
    expect(slab.matrixWorld.elements[12]).toBeCloseTo(worldRect.cx, 3);
    expect(slab.matrixWorld.elements[14]).toBeCloseTo(worldRect.cz, 3);
  });
});
