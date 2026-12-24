import { gzipSync } from "node:zlib";
import { type Bench, BODY_SLAB, type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { ColliderField } from "../../colliderField.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { collideSpaces } from "../../world/halls.ts";
import { BLOCK_Y } from "../../world/levels.ts";
import { openParcel } from "../../world/parcel.ts";
import { inQuad } from "../../world/plan.ts";
import { collidePieces } from "../livingVenue.ts";
import type { Deed, LiveRoom, Piece, Room, VenuePack } from "../venue.ts";
import { MALL_HALL } from "./mallHall.ts";
import { climbAlong, ENTRANCE, ESCALATOR_RUN, ESCALATORS, floorsAt, INSIDE, type Level, LEVELS, LIFT, MALL, SIDE_DOOR, UNITS } from "./mallPlan.ts";
import { MALL_SEATS } from "./mallSeats.ts";
import { MODELS } from "./models.ts";
import venue from "./venue.ts";

const HOME = { x: 0, y: BLOCK_Y, z: 0, rotY: 0 };
const ROOM = { seed: 1 } as Room;
const BODY = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const CELL = 0.2;
const ARM = 1.3;
const BUDGET = { kilobytes: 900 } as const;

let pack: VenuePack;
let bytes: ArrayBuffer;
let field: ColliderField;

beforeAll(() => {
  stubBrowser();
  bytes = bakeVenue(MODELS);
  pack = openParcel<VenuePack>(bytes.slice(0));
  const { pieces } = venue.furnish(ROOM);
  field = new ColliderField([...collideSpaces(HOME, MALL_HALL.walls), ...collidePieces(HOME, pieces, pack.solids)]);
}, 120_000);
afterAll(() => vi.unstubAllGlobals());

const isAtHeight = (y: number) => ({ bottom, top }: Collider) => bottom < y + BODY_SLAB.to && top > y + BODY_SLAB.from;
const isFree = (x: number, y: number, z: number) => field.around(x / WORLD_SCALE, z / WORLD_SCALE).filter(isAtHeight(y)).every((collider) => distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE >= BODY - 0.01);
const startOf = (level: Level): readonly [number, number] => {
  if (level === 0) return [(ENTRANCE.x0 + ENTRANCE.x1) / 2, -0.8];
  const { x, foot, heading } = ESCALATORS.find(({ from, goesUp }) => goesUp && from + 1 === level)!;
  return [x, foot + heading * (ESCALATOR_RUN + 0.5)];
};

function strollOn(level: Level): (readonly [number, number])[] {
  const y = level * MALL.storey;
  const floors = floorsAt(level);
  const [first, seen] = [startOf(level), new Set<string>()];
  const queue: [number, number][] = [[0, 0]];
  const reached: (readonly [number, number])[] = [];
  for (const [column, row] of queue) {
    const [x, z] = [first[0] + column * CELL, first[1] + row * CELL];
    if (seen.has(`${column}:${row}`) || !floors.some((floor) => inQuad(floor, x, z)) || !isFree(x, y, z)) continue;
    seen.add(`${column}:${row}`);
    reached.push([x, z]);
    queue.push([column + 1, row], [column - 1, row], [column, row + 1], [column, row - 1]);
  }
  return reached;
}

function open(): { step(clock: number): void; readonly deeds: Deed[]; readonly moved: Map<string, Piece>; readonly now: { clock: number } } {
  const notes = new Map<string, Bench>();
  const [deeds, moved, now]: [Deed[], Map<string, Piece>, { clock: number }] = [[], new Map(), { clock: 0 }];
  const ignore = () => undefined;
  const room: LiveRoom = {
    room: ROOM,
    inWorld: new THREE.Matrix4(),
    notes: { read: (name) => notes.get(name) ?? null, write: (name, work) => void notes.set(name, { id: name, work, by: "somebody", at: now.clock * 1000 }) },
    move: (mover, piece) => void moved.set(mover, piece),
    offer: (deed) => void deeds.push(deed),
    pose: ignore, signal: ignore, show: ignore, shine: ignore, play: ignore, bend: ignore, direct: ignore, hang: ignore,
    sculpt: () => ignore,
    inRoom: ({ x, y, z }) => [x, y, z],
  };
  const running = venue.run(room);
  return {
    deeds, moved, now,
    step(clock) {
      now.clock = clock;
      deeds.length = 0;
      running.step({ dt: 1 / 60, clock, hour: 12, day: 1, guests: [], passers: [], held: new Set() });
    },
  };
}

describe("the shopping centre as a place", () => {
  it("arrives in one parcel that is worth the walk", () => {
    const kilobytes = gzipSync(new Uint8Array(bytes)).length / 1024;
    console.info(`mall: ${kilobytes.toFixed(0)} kB, ${pack.kit.index.length} corners`);
    expect(kilobytes).toBeLessThan(BUDGET.kilobytes);
  });

  it("places every model of its parcel and nothing else", () => {
    const { pieces, moving, seats } = venue.furnish(ROOM);
    expect(new Set([...pieces, ...Object.values(moving)].map(({ asset }) => asset))).toEqual(new Set(Object.keys(pack.solids)));
    expect(Object.keys(seats).filter((asset) => !(asset in pack.solids))).toEqual([]);
  });

  it("lets a visitor walk to every shop, seat, button and escalator of each storey", () => {
    const { pieces } = venue.furnish(ROOM);
    const world = open();
    world.step(100);
    const levers = world.deeds.map(({ at, verb }) => ({ name: verb, at }));
    const seats = pieces.flatMap(({ asset, at: [x, y, z], turn = 0 }) => (MALL_SEATS[asset] ?? []).map(({ at: [side, up, ahead] }) => ({ name: asset, at: [x + side * Math.cos(turn) + ahead * Math.sin(turn), y + up, z - side * Math.sin(turn) + ahead * Math.cos(turn)] as const })));
    const inShop = (level: Level, x: number, z: number) => UNITS.some((unit) => unit.level === level && inQuad(unit.quad, x, z));
    for (const level of LEVELS) {
      const reached = strollOn(level);
      const y = level * MALL.storey;
      const nearest = (x: number, z: number) => Math.min(...reached.map(([rx, rz]) => Math.hypot(rx - x, rz - z)));
      const far = [...levers, ...seats].filter(({ at: [x, up, z] }) => up >= y && up < y + 2.5 && !inShop(level, x, z) && !inQuad(LIFT.car, x, z) && nearest(x, z) > ARM);
      expect(far.map(({ name, at }) => `${name} at ${at.map((side) => side.toFixed(1)).join(", ")}`), `storey ${level}`).toEqual([]);
      for (const { from, x, foot, heading, goesUp } of ESCALATORS) {
        if ((goesUp ? from : from + 1) === level) expect(nearest(x, goesUp ? foot : foot + heading * ESCALATOR_RUN), `escalator ${from}`).toBeLessThan(0.4);
      }
      for (const { name, quad: { x0, x1, z0, z1 }, opens } of UNITS.filter((unit) => unit.level === level)) expect(nearest(opens === "front" ? 0 : opens === "left" ? x0 : x1, opens === "front" ? z1 : (z0 + z1) / 2), name).toBeLessThan(ARM);
      if (level === 0) expect(nearest(INSIDE.x0, (SIDE_DOOR.z0 + SIDE_DOOR.z1) / 2), "side door").toBeLessThan(0.6);
    }
  });

  it("leaves room for somebody on every step of the escalators and inside the lift on every storey", () => {
    for (const { from, x, foot, heading } of ESCALATORS) {
      for (let along = 0; along <= ESCALATOR_RUN; along += 0.05) expect(isFree(x, from * MALL.storey + climbAlong(along), foot + heading * along), `escalator ${from}, ${along.toFixed(2)} m along`).toBe(true);
    }
    for (const level of LEVELS) expect(isFree(0, level * MALL.storey, (LIFT.car.z0 + LIFT.car.z1) / 2), `lift on storey ${level}`).toBe(true);
  });

  it("sends the lift where somebody asks, for everybody alike, and leaves it alone on its way", () => {
    const world = open();
    const verbs = () => world.deeds.filter(({ verb }) => verb !== "Drop a ball").map(({ verb }) => verb);
    const press = (verb: string) => world.deeds.find((deed) => deed.verb === verb)!.press();
    const wide = (level: number) => world.moved.get(`gate_${level * 2}`)!.scale![0];
    const height = () => world.moved.get("lift_car")!.at[1];
    world.step(100);
    expect([height(), verbs()]).toEqual([0, ["Call the lift", "Call the lift", "Go up to floor 1"]]);
    press("Go up to floor 1");
    world.step(103);
    expect(height()).toBeGreaterThan(0);
    expect(verbs()).toEqual([]);
    expect(LEVELS.map(wide)).toEqual([1, 1, 1]);
    world.step(130);
    expect([height(), verbs()]).toEqual([4, ["Call the lift", "Call the lift", "Go up to floor 2", "Go down to floor 0"]]);
    expect(wide(1)).toBeLessThan(0.2);
    expect([wide(0), wide(2)]).toEqual([1, 1]);
    press("Go up to floor 2");
    world.step(160);
    expect([height(), verbs()]).toEqual([8, ["Call the lift", "Call the lift", "Go down to floor 1"]]);
    press("Call the lift");
    world.step(190);
    expect(height()).toBe(0);
  });
});
