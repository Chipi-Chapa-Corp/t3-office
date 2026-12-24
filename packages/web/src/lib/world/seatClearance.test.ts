import { getSeatSlots, type PlacedFurniture, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SITTABLE_FURNITURE } from "../collisions.ts";
import { createFurnitureMesh } from "../furniture3d.ts";
import { loadModel } from "../modelLoader.ts";
import { Seating } from "../people/seating.ts";
import { Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { stubBrowser, visibleTriangles } from "../physics/testing/realModels.ts";
import { sitOnFurniture } from "../sitting3d.ts";
import { cutsBetween, type Solid, solidOf, solidOfModel } from "../things/testing/clearance.ts";
import { carveCellar } from "./cellar/cellarProps.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { SEAT_POSES } from "./seatPoses.ts";
import { type Seated, TownSeats } from "./seats.ts";
import { STILL } from "./sways.ts";
import { CARVED_ON_APPROACH, carveOnApproach, WORKSHOPS } from "./workshop.ts";

const DEEPEST = 0.026;
const FRAMES = 12;
const DT = 1 / 30;

interface Seat extends Seated {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^sofa_set raincoat: hem/, upTo: 0.065, because: "the skirt of a wide coat lies over the soft arm of the sofa" },
  { what: /^(sofa|armchair|beanbag|lounge_bench) raincoat: (hem|bag|torso)/, upTo: 0.085, because: "a wide coat spreads and is sat on" },
  { what: /^(sofa|armchair|beanbag) /, upTo: 0.036, because: "a cushion gives way under the thighs" },
  { what: /^meeting_table puffer: torso/, upTo: 0.045, because: "a puffer is soft where it meets the edge of the table" },
  { what: /^meeting_table \w+: legs/, upTo: 0.038, because: "the seat is padded" },
  { what: / raincoat: (hem|torso)/, upTo: 0.035, because: "the skirt of a wide coat hangs over the edge of the seat" },
];

const limitOf = (name: string) => EXCUSED.find(({ what }) => what.test(name))?.upTo ?? DEEPEST;
const seatsOf = (asset: string) => new TownSeats([{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]).all;

function cutsOf(solid: Solid, { x, z, yaw, floor, height, posture }: Seat, look: (typeof LOOKS)[string]) {
  const [actor, seating, target] = [new Actor(look), new Seating(), new THREE.Vector3()];
  const doll = new Doll(look, actor.skeleton);
  const chair = { x: 0, z: 0, yaw: 0, floor, height: height!, posture };
  for (let i = 0; i < FRAMES; i += 1) {
    seating.move(actor.root.position, target, chair, height === 0, 0, actor.body, DT);
    actor.root.position.y = floor;
    for (const _ of actor.play({ pace: 0, seat: seating.seatedOn(actor.body) ?? undefined }, DT / 2));
    seating.bend(actor.body, 0, STILL, DT);
  }
  actor.root.updateMatrixWorld(true);
  return cutsBetween(solid, new THREE.Matrix4().makeRotationY(-yaw).multiply(new THREE.Matrix4().makeTranslation(-x, 0, -z)), actor.body, doll);
}

function sinkingInto(asset: string, solid: Solid, seats: readonly Seat[]): string[] {
  return seats.flatMap((seat, i) => Object.entries(LOOKS).flatMap(([dress, look]) =>
    cutsOf(solid, seat, look).flatMap(({ limb, side, depth }) => {
      const name = `${asset} ${dress}: ${side && `${side} `}${limb} inside`;
      return depth > limitOf(name) ? [`${name} by ${(depth * 100).toFixed(1)} cm on seat ${i + 1}`] : [];
    })));
}

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe("a seat of the town", () => {
  let models: ReadonlyMap<string, PackedGeometry>;

  beforeAll(() => {
    models = new Map([...Object.values(WORKSHOPS).flatMap((carve) => carve()), ...carveOnApproach([...CARVED_ON_APPROACH]), ...carveCellar()]);
  }, 60_000);

  it.each(Object.keys(SEAT_POSES))("holds a person who does not sink into it: %s", (asset) => {
    const seats = seatsOf(asset);
    const shown = seats.filter(({ floor }, i) => seats.length < 5 || floor !== seats[i - 1]?.floor);
    expect(sinkingInto(asset, solidOfModel(models.get(asset)!), shown)).toEqual([]);
  }, 60_000);
});

describe("a seat of the office", () => {
  beforeAll(stubBrowser);
  afterAll(() => void vi.unstubAllGlobals());

  it.each([...SITTABLE_FURNITURE])("holds a person who does not sink into it: %s", async (kind) => {
    await loadModel(`furniture/${kind}`);
    const item: PlacedFurniture = { id: kind, kind, x: 0, y: 0, rotation: 0, lit: false };
    const seats = getSeatSlots(item).map(({ x, y, rotation }) => ({ ...sitOnFurniture(kind), x: x * WORLD_SCALE, z: y * WORLD_SCALE, yaw: rotation }));
    expect(sinkingInto(kind, solidOf(visibleTriangles(createFurnitureMesh(kind, false))), seats)).toEqual([]);
  }, 60_000);
});
