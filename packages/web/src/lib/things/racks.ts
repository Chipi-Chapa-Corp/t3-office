import { DEFAULT_VINYL_TRACK_ID, type ObjectTransform, type OfficeLayout, type PlacedFurniture, planWorkstations, SPRAY_PAINT_COLORS, VINYL_TRACKS, type VinylTrackId, WORLD_SCALE } from "@t3-office/protocol";
import { toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import type { Press, ThingHome } from "./thing.ts";

interface Place {
  readonly kind: string;
  readonly at: Vec;
  readonly rotY: number;
  readonly pitch?: number;
  readonly press?: Press;
}

export const RACK = {
  sill: 0.16,
  board: { x: -0.5, y: 0.61 },
  shelf: { x: -0.07, y: 0.68, z: -0.07, turn: 0.5 },
  scooter: { x: 0.18, z: 0.045 },
} as const;
export const CANS = { shelf: 1.02, z: -0.04, apart: 0.2, bucket: { shelf: 0.5, x: 0.28, z: 0 } } as const;
export const RAIL = { rows: [1.18, 1.43], z: -0.285, apart: 0.11, half: 0.62 } as const;
const PLATTER: Vec = [-0.17, 0.984, -0.015];
const LEANS_BACK = -0.08;

const ON_DESK: Vec = [1.17, 0.845, 0.235];

const RACKED: Readonly<Partial<Record<PlacedFurniture["kind"], readonly Place[]>>> = {
  coffee_table: [
    { kind: "coffee", at: [0.28, 0.41, 0.1], rotY: 0.6 },
    { kind: "book", at: [-0.18, 0.4, 0.05], rotY: 0.15 },
  ],
  ride_rack: [
    { kind: "skateboard", at: [RACK.board.x, RACK.board.y, -0.06], rotY: 0, pitch: -1.5 },
    { kind: "rollerblades", at: [RACK.shelf.x, RACK.shelf.y, RACK.shelf.z], rotY: RACK.shelf.turn },
    { kind: "scooter", at: [RACK.scooter.x, RACK.sill, RACK.scooter.z], rotY: Math.PI / 2 },
  ],
  spray_rack: [
    ...SPRAY_PAINT_COLORS.map(({ id }, i) => ({ kind: `spray_${id}`, at: [(i - 2) * CANS.apart, CANS.shelf, CANS.z], rotY: 0 }) as const),
    { kind: "bucket", at: [CANS.bucket.x, CANS.bucket.shelf, CANS.bucket.z], rotY: 0.4 },
  ],
};

function recordsAt({ id: furnitureId, lit, track = DEFAULT_VINYL_TRACK_ID }: PlacedFurniture): Place[] {
  const turnTo = (next: VinylTrackId | null): Press["request"] => ({ type: "interact_furniture", furnitureId, track: next });
  const sleeves = VINYL_TRACKS.flatMap(({ id, title }, i): Place[] =>
    id === track ? [] : [{ kind: `sleeve_${id}`, at: [(i - 4.5) * RAIL.apart, RAIL.rows[i % 2]!, RAIL.z], rotY: 0, pitch: LEANS_BACK, press: { title, action: "Play", request: turnTo(id) } }],
  );
  const { title } = VINYL_TRACKS.find(({ id }) => id === track)!;
  return [...sleeves, { kind: "turntable", at: PLATTER, rotY: 0, press: { title, action: lit ? "Stop" : "Play", request: turnTo(lit ? null : track) } }];
}

const placesOf = (item: PlacedFurniture): readonly Place[] => (item.kind === "jukebox" ? recordsAt(item) : (RACKED[item.kind] ?? []));

export const isRack = (item: PlacedFurniture): boolean => placesOf(item).length > 0;

const stockPlaces = (places: readonly Place[], name: string, footing: Pick<ObjectTransform, "x" | "y" | "z" | "rotY">): ThingHome[] =>
  places.map(({ kind, at: [side, up, ahead], rotY, ...rest }, i) => ({ id: `${kind}:${name}-${i + 1}`, ...toWorldSpot(footing, side, ahead), y: footing.y + up, rotY: footing.rotY + rotY, ...rest }));

export function stockRacks(furniture: readonly PlacedFurniture[], floorAt: (item: PlacedFurniture) => number): ThingHome[] {
  return furniture.flatMap((item) => stockPlaces(placesOf(item), item.id, { x: item.x * WORLD_SCALE, y: floorAt(item), z: item.y * WORLD_SCALE, rotY: item.rotation }));
}

export function stockDesks(layout: OfficeLayout): ThingHome[] {
  return planWorkstations(layout).flatMap(({ desk }) => {
    const [side, up, ahead] = ON_DESK;
    const name = ["desk", desk.x, desk.z].map((part) => (typeof part === "number" ? Math.round(part * 100) : part)).join("-");
    return stockPlaces([{ kind: "coffee", at: [side * desk.sx, up, ahead * desk.sz], rotY: 0 }], name, desk);
  });
}
