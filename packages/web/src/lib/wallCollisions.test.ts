import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  WORLD_SCALE,
  buildOfficeNavGrid,
  findOfficePath,
  type OfficeLayout,
  type T3ThreadSummary,
} from "@t3-office/protocol";
import { buildOfficeLayout } from "../../../server/src/layout.ts";
import {
  buildOfficeColliders,
  moveCircleThroughOffice,
  resolveCircleCollisions,
} from "./collisions.ts";
import { buildOfficeWorld3D, toLayoutX, toLayoutY } from "./office3dBuilder.ts";

const PLAYER_RADIUS = 9;
const FRAME_RATES = [144, 60, 30, 20];
const SPEEDS = { walking: 340, skateboard: 500 };
const WALL_BASE_COLOR = 0xebe4d8;

interface VisibleWall {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function createCanvasStub(): unknown {
  const context: Record<PropertyKey, unknown> = new Proxy(
    {},
    {
      get: (_target, key) => {
        if (key === "measureText") return () => ({ width: 10 });
        if (String(key).endsWith("Gradient")) return () => ({ addColorStop: () => undefined });
        return () => undefined;
      },
      set: () => true,
    },
  );
  return { width: 1, height: 1, style: {}, getContext: () => context, addEventListener: () => undefined };
}

function createMap(roomCount: number, subagentsPerRoom: number): OfficeLayout {
  const threads = Array.from(
    { length: roomCount },
    (_, room): T3ThreadSummary => ({
      id: `t-${room}`,
      hostId: "host",
      projectId: "project",
      projectName: "project",
      title: `Room ${room}`,
      status: "running",
      updatedAt: "2026-12-23T18:00:00Z",
      model: "model",
      provider: "claude",
      branch: null,
      lastActivity: null,
      subagents: Array.from({ length: (room * subagentsPerRoom) % 8 }, (_, sub) => ({
        id: `s-${room}-${sub}`,
        parentThreadId: `t-${room}`,
        childThreadId: null,
        title: "Subagent",
        role: "Worker",
        status: "running",
        provider: "claude",
        writable: true,
        lastActivity: null,
      })),
    }),
  );
  return buildOfficeLayout(threads);
}

function renderedWalls(layout: OfficeLayout): VisibleWall[] {
  const walls: VisibleWall[] = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  buildOfficeWorld3D(layout).root.traverse((object) => {
    if (!(object instanceof THREE.InstancedMesh)) return;
    if (!(object.material instanceof THREE.MeshStandardMaterial)) return;
    if (object.material.color.getHex() !== WALL_BASE_COLOR) return;
    for (let i = 0; i < object.count; i += 1) {
      object.getMatrixAt(i, matrix);
      matrix.decompose(position, rotation, scale);
      walls.push({
        x: toLayoutX(position.x),
        y: toLayoutY(position.z),
        w: scale.x / WORLD_SCALE,
        h: scale.z / WORLD_SCALE,
      });
    }
  });
  return walls;
}

describe("walls the player sees are walls the player cannot cross", () => {
  beforeAll(() => {
    vi.stubGlobal("document", { createElement: createCanvasStub, createElementNS: createCanvasStub });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
  });

  const maps = [
    ["empty office", createMap(0, 0)],
    ["3 rooms", createMap(3, 3)],
    ["8 rooms", createMap(8, 7)],
  ] as const;

  it.each(maps)("blocks every rendered wall at any speed and frame rate: %s", (_name, layout) => {
    const colliders = buildOfficeColliders(layout, []);
    const crossed: string[] = [];
    let attempts = 0;
    for (const wall of renderedWalls(layout)) {
      const vertical = wall.h > wall.w;
      const length = vertical ? wall.h : wall.w;
      for (let along = -length / 2 + 4; along <= length / 2 - 4; along += 23) {
        for (const side of [-1, 1]) {
          const start = vertical
            ? { x: wall.x + side * 30, y: wall.y + along }
            : { x: wall.x + along, y: wall.y + side * 30 };
          const free = resolveCircleCollisions(start.x, start.y, PLAYER_RADIUS, colliders);
          if (free.x !== start.x || free.y !== start.y) continue;
          for (const [mode, speed] of Object.entries(SPEEDS)) {
            for (const fps of FRAME_RATES) {
              attempts += 1;
              const step = (-side * speed) / fps;
              let pos = start;
              for (let travelled = 0; travelled < 90; travelled += Math.abs(step)) {
                const to = vertical ? { x: pos.x + step, y: pos.y } : { x: pos.x, y: pos.y + step };
                pos = moveCircleThroughOffice(pos, to, PLAYER_RADIUS, colliders, layout);
              }
              const distance = side * (vertical ? pos.x - wall.x : pos.y - wall.y);
              if (distance < PLAYER_RADIUS) crossed.push(`${mode}@${fps}fps ${JSON.stringify(start)}`);
            }
          }
        }
      }
    }
    expect(attempts).toBeGreaterThan(400);
    expect(crossed).toEqual([]);
  });

  it.each(maps)("keeps every doorway passable across its visible width: %s", (_name, layout) => {
    const colliders = buildOfficeColliders(layout, []);
    const hall = layout.hallwayRect;
    const hallCenter = { x: hall.x + hall.w / 2, y: hall.y + hall.h / 2 };
    const clearance = PLAYER_RADIUS + 1;
    const portal = layout.newRoomDoor.rect;
    const doors = [...layout.rooms, layout.janitorRoom!].map(({ rect, doorRect }) => {
      const wallY = doorRect.y > rect.y + rect.h / 2 ? rect.y + rect.h : rect.y;
      return { x: doorRect.x + doorRect.w / 2, y: wallY, half: doorRect.w / 2, horizontal: false };
    });
    doors.push({ x: hall.x, y: hallCenter.y, half: 1.1 / WORLD_SCALE, horizontal: true });
    doors.push({ x: hall.x + hall.w, y: portal.y + portal.h / 2, half: 2 * clearance, horizontal: true });
    for (const door of doors) {
      for (const offset of [-(door.half - clearance), 0, door.half - clearance]) {
        for (const direction of [-1, 1]) {
          const at = (distance: number) =>
            door.horizontal
              ? { x: door.x + distance, y: door.y + offset }
              : { x: door.x + offset, y: door.y + distance };
          const reached = moveCircleThroughOffice(
            at(-direction * 20),
            at(direction * 20),
            PLAYER_RADIUS,
            colliders,
            layout,
          );
          expect(reached.x).toBeCloseTo(at(direction * 20).x, 3);
          expect(reached.y).toBeCloseTo(at(direction * 20).y, 3);
        }
      }
    }
  });

  it.each(maps)("routes agents to their desks without crossing a rendered wall: %s", (_name, layout) => {
    const walls = renderedWalls(layout);
    const grid = buildOfficeNavGrid(layout, [], { includeExterior: true });
    const hall = layout.hallwayRect;
    const outside = { x: hall.x - 237, y: hall.y + hall.h / 2 };
    for (const zone of layout.zones) {
      if (!zone.agentSeat || !zone.roomId) continue;
      const path = [outside, ...findOfficePath(grid, outside, zone.agentSeat)];
      for (let leg = 1; leg < path.length; leg += 1) {
        const a = path[leg - 1]!;
        const b = path[leg]!;
        const samples = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
        for (let i = 0; i <= samples; i += 1) {
          const x = a.x + ((b.x - a.x) * i) / samples;
          const y = a.y + ((b.y - a.y) * i) / samples;
          const hit = walls.some((w) => Math.abs(x - w.x) < w.w / 2 && Math.abs(y - w.y) < w.h / 2);
          expect(hit, `${zone.id} at ${x},${y}`).toBe(false);
        }
      }
    }
  });
});
