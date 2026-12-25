import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { LOOKS } from "../people/testing/looks.ts";
import { sitOn } from "../people/testing/sitter.ts";
import { cutsBetween, type Solid, solidOfModel } from "../things/testing/clearance.ts";
import { standPiece } from "../venues/livingVenue.ts";
import type { Recipes, Room, Venue } from "../venues/venue.ts";
import type { Placement } from "./plan.ts";
import { TownSeats } from "./seats.ts";

const DEEPEST = 0.026;
const EXCUSED: readonly { readonly what: RegExp; readonly upTo: number; readonly because: string }[] = [
  { what: /_bed-.*: (head|bag)/, upTo: 0.045, because: "a pillow and a mattress give way" },
  { what: / raincoat: (hem|torso)/, upTo: 0.036, because: "the skirt of a wide coat hangs over the edge of the seat" },
];
const ROUND_A_SEAT = 1.1;
const HERE = { x: 0, y: 0, z: 0, rotY: 0 };
const ROOM: Room = { halfWidth: 3.65, back: -6.6, front: 0.76, height: 2.55, deep: 0.5, doorX: -1.5, paint: 0, seed: 1, parts: [{ quad: { x0: -3.65, x1: 3.65, z0: -6.6, z1: 0.76 }, low: 0, high: 2.55 }] };

const recipes = import.meta.glob<{ readonly MODELS: Recipes }>(["../venues/*/models.ts", "../homes/flats/*/models.ts"], { eager: true });
const venues = import.meta.glob<{ readonly default: Venue }>(["../venues/*/venue.ts", "../homes/flats/*/venue.ts"], { eager: true });
const INTERIORS = Object.entries(venues).map(([path, { default: venue }]) => [path.split("/").at(-2)!, venue, recipes[path.replace("venue.ts", "models.ts")]!.MODELS] as const);

interface Model {
  readonly solid: Solid;
  readonly box: THREE.Box3;
}

function modelOf(recipe: Recipes[string]): Model | null {
  const carving = recipe().build();
  if (carving.solids?.length === 0) return null;
  const solid = solidOfModel(carving);
  return { solid, box: new THREE.Box3().setFromArray(solid.triangles) };
}

const limitOf = (name: string) => EXCUSED.find(({ what }) => what.test(name))?.upTo ?? DEEPEST;
const euler = new THREE.Euler();
const matrixOf = ({ x, y, z, rotY, pitch = 0, roll = 0, scale }: Placement) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(euler.set(pitch, rotY, roll, "YXZ")), typeof scale === "number" ? new THREE.Vector3().setScalar(scale) : new THREE.Vector3(...scale));

beforeAll(() => void vi.useFakeTimers({ toFake: ["performance"] }));
afterAll(() => void vi.useRealTimers());

describe("a seat inside a house", () => {
  it.each(INTERIORS)("leaves room for the person among all that stands around it: %s", (_name, venue, recipes) => {
    const { pieces, moving, seats } = venue.furnish(ROOM);
    const placed = [...pieces, ...Object.values(moving)].map((piece) => standPiece(HERE, piece));
    const models = new Map([...new Set(placed.map(({ asset }) => asset))].flatMap((asset) => (asset in recipes ? [[asset, modelOf(recipes[asset]!)] as const] : [])));
    const standing = placed.flatMap((placement) => {
      const { asset } = placement;
      const model = models.get(asset);
      if (!model) return [];
      const at = matrixOf(placement);
      return [{ asset, solid: model.solid, at, box: model.box.clone().applyMatrix4(at) }];
    });
    const wrong = new TownSeats(placed, seats).all.flatMap((seat) => {
      const nook = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(seat.x, seat.floor + 0.8, seat.z), new THREE.Vector3(ROUND_A_SEAT * 2, 1.7, ROUND_A_SEAT * 2));
      const around = standing.filter(({ box }) => box.intersectsBox(nook));
      return Object.entries(LOOKS).flatMap(([dress, look]) => {
        const { body, doll, fromWorld } = sitOn(seat, look);
        return around.flatMap(({ asset, solid, at }) => cutsBetween(solid, fromWorld.clone().multiply(at), body, doll).flatMap(({ limb, side, depth }) => {
          const name = `${seat.id} ${dress}: ${side && `${side} `}${limb}`;
          return depth > limitOf(name) ? [`${name} ${(depth * 100).toFixed(1)} cm inside ${asset}`] : [];
        }));
      });
    });
    expect(wrong).toEqual([]);
  }, 60_000);
});
