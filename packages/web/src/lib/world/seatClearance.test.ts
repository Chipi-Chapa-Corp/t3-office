import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { Seating } from "../people/seating.ts";
import { Actor } from "../people/testing/actor.ts";
import { Doll } from "../people/testing/doll.ts";
import { LOOKS } from "../people/testing/looks.ts";
import { cutsBetween, type Solid, solidOfModel } from "../things/testing/clearance.ts";
import type { PackedGeometry } from "./kitFormat.ts";
import { SEAT_POSES } from "./seatPoses.ts";
import { type TownSeat, TownSeats } from "./seats.ts";
import { STILL } from "./sways.ts";
import { type Workshop, WORKSHOPS } from "./workshop.ts";

const DEEPEST = 0.026;
const FRAMES = 12;
const DT = 1 / 30;
const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /^sofa_set raincoat: hem/, upTo: 0.065, because: "the skirt of a wide coat lies over the soft arm of the sofa" },
  { what: / raincoat: (hem|torso)/, upTo: 0.035, because: "the skirt of a wide coat hangs over the edge of the seat" },
];

const limitOf = (name: string) => EXCUSED.find(({ what }) => what.test(name))?.upTo ?? DEEPEST;
const seatsOf = (asset: string) => new TownSeats([{ asset, x: 0, y: 0, z: 0, rotY: 0, scale: 1 }]).all;

function cutsOf(solid: Solid, { x, z, yaw, floor, height, posture }: TownSeat, look: (typeof LOOKS)[string]) {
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

describe("a seat of the town", () => {
  const models = new Map<string, PackedGeometry>();

  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["performance"] });
    for (const workshop of Object.keys(WORKSHOPS) as Workshop[]) for (const [name, model] of WORKSHOPS[workshop]()) models.set(name, model);
  }, 60_000);
  afterAll(() => void vi.useRealTimers());

  it.each(Object.keys(SEAT_POSES))("holds a person who does not sink into it: %s", (asset) => {
    const solid = solidOfModel(models.get(asset)!);
    const seats = seatsOf(asset);
    const shown = seats.filter(({ floor }, i) => seats.length < 5 || floor !== seats[i - 1]?.floor);
    const wrong = shown.flatMap((seat) => Object.entries(LOOKS).flatMap(([dress, look]) =>
      cutsOf(solid, seat, look).flatMap(({ limb, side, depth }) => {
        const name = `${asset} ${dress}: ${side && `${side} `}${limb} inside`;
        return depth > limitOf(name) ? [`${seat.id} ${name} by ${(depth * 100).toFixed(1)} cm`] : [];
      })));
    expect(wrong).toEqual([]);
  }, 60_000);
});
