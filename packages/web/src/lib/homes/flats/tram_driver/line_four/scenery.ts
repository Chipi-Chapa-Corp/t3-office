import type { Piece } from "../../../../venues/venue.ts";
import type { Vec } from "../../../../world/sculptor.ts";
import type { Ride } from "./driving.ts";
import { BENCH, BRIDGE, CAVITY, LOOP_STEPS, PANEL, RAIL } from "./sizes.ts";
import { lengthOf, POINTS, spotOn, STOP_NAMES, STOPS, type Stop, type Track, TRACKS } from "./track.ts";

export const SEEN_WITHIN = 58;
const MEETS_AGAIN = 18;
const PARTS_FOR = 20;
const TURNED = Math.PI;

interface Place {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

export interface Scene {
  readonly name: string;
  readonly piece: Piece;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

export function aside(track: Track, along: number, across: number, out: number): Place {
  const { x, z, turn } = spotOn(track, along);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  return { x: x + across * cos + out * sin, z: z - across * sin + out * cos, turn };
}

export function pieceFrom(ride: Pick<Ride, "track" | "along">, { x, z, turn }: Place, piece: Piece): Piece {
  const here = spotOn(ride.track, ride.along);
  const [dx, dz] = [x - here.x, z - here.z];
  const [cos, sin] = [Math.cos(here.turn), Math.sin(here.turn)];
  return { ...piece, at: [dx * cos - dz * sin, piece.at[1], dx * sin + dz * cos], turn: turn - here.turn };
}

export function atStop(ride: Pick<Ride, "track" | "along">, stop: Stop, piece: Piece): Piece {
  const { track, at } = STOPS[stop];
  const [across, , out] = piece.at;
  const place = aside(track, at, across, out);
  return pieceFrom(ride, { ...place, turn: place.turn + (piece.turn ?? 0) }, piece);
}

export function isInSight(ride: Pick<Ride, "track" | "along">, { x, z }: Pick<Place, "x" | "z">): boolean {
  const here = spotOn(ride.track, ride.along);
  return Math.hypot(x - here.x, z - here.z) < SEEN_WITHIN;
}

type Zone = "bricks" | "paper" | "boards" | "pipes" | "tiles";
const BRICKS = [0xa8563c, 0x9a4c36, 0xb0623f] as const;

function wallsAt(track: Track, along: number): { readonly left: Zone; readonly right: Zone } | null {
  if (along > BRIDGE.from - 6 && along < BRIDGE.to + 2) return null;
  if (along < 74) return { left: "bricks", right: "bricks" };
  if (along < BRIDGE.from) return { left: "boards", right: "paper" };
  if (along < POINTS) return { left: "boards", right: "boards" };
  if (track === "branch") return Math.abs(along - STOPS.someone.at) < 24 ? { left: "tiles", right: "tiles" } : { left: "pipes", right: "bricks" };
  return { left: "pipes", right: "bricks" };
}

function* scenesOn(track: Track): Generator<Scene> {
  const start = track === "loop" ? 0 : POINTS;
  const end = lengthOf(track);
  const isOwn = (along: number) => track === "loop" || along >= POINTS;
  const scene = (name: string, piece: Piece, along: number, across: number, out: number, turn = 0): Scene => {
    const place = aside(track, along, across, out);
    return { name: `${track}_${name}`, piece: { ...piece, at: [0, piece.at[1], 0] }, x: place.x, z: place.z, turn: place.turn + turn };
  };
  const low = CAVITY.ground;
  for (let along = start; along < end; along += RAIL.every) {
    const nth = Math.round(along / RAIL.every);
    yield scene(`rail${nth}`, { asset: "match_track", at: [0, low, 0] }, along, 0, 0);
  }
  for (let along = start; along < end; along += PANEL.every) {
    const nth = Math.round(along / PANEL.every);
    const walls = wallsAt(track, along);
    if (!walls) continue;
    yield scene(`ground${nth}`, { asset: "dust_floor", at: [0, low, 0], tint: walls.right === "tiles" ? 0x8f8a80 : 0xffffff }, along, 0, 0);
    const isParting = along > POINTS && (along < POINTS + PARTS_FOR || along > end - MEETS_AGAIN);
    if (isParting || !isOwn(along)) continue;
    const isAtHome = walls.right === "paper" && Math.abs(along - STOPS.home.at) < PANEL.every / 2;
    yield scene(`left${nth}`, { asset: `wall_${walls.left}`, at: [0, low, 0], tint: walls.left === "bricks" ? BRICKS[nth % 3]! : 0xffffff }, along, 0, CAVITY.left);
    yield scene(`right${nth}`, { asset: isAtHome ? "wall_torn" : `wall_${walls.right}`, at: [0, low, 0], tint: walls.right === "bricks" ? BRICKS[(nth + 1) % 3]! : 0xffffff }, along, 0, CAVITY.right, TURNED);
    if (nth % 2 === 0) yield scene(`joist${nth}`, { asset: "joist", at: [0, CAVITY.high - 1.2, 0] }, along, 0, 0);
  }
  if (track === "branch") return;
  yield scene("bridge", { asset: "level_bridge", at: [0, low, 0] }, (BRIDGE.from + BRIDGE.to) / 2, 0, 0);
  for (let step = 0; step < LOOP_STEPS; step += 1) yield scene(`city${step}`, { asset: "city_asleep", at: [0, -9 + (step % 3) * 1.6, 0] }, (BRIDGE.from + BRIDGE.to) / 2, (step - (LOOP_STEPS - 1) / 2) * 6.4, -34 - (step % 2) * 5);
}

export const SCENES: readonly Scene[] = TRACKS.flatMap((track) => [...scenesOn(track)]);

export const DRESSING: Readonly<Record<Stop, readonly Piece[]>> = {
  depot: [
    { asset: "platform_matchbox", at: [0, 0, 4.2] },
    { asset: "chess_corner", at: [-4.6, 0, 5.4] },
    { asset: "buffer_reel", at: [4.8, 0, 5.8], turn: 0.4 },
    { asset: "brick_nook", at: [-1.4, 0, 6.6] },
  ],
  home: [
    { asset: "platform_cigar", at: [0, 0, 4.2] },
    { asset: "cigar_house", at: [-4.4, 0, 5.6], turn: 2.7 },
    { asset: "thimble_stove", at: [-1.9, 0, 6.4] },
    { asset: "pin_cushion", at: [4.6, 0, 5.6] },
  ],
  sorry: [
    { asset: "platform_book", at: [0, 0, 4.2] },
    { asset: "lost_heap", at: [4.5, 0, 5.4] },
    { asset: "lost_counter", at: [-3.9, 0, 5.4], turn: Math.PI },
  ],
  someone: [
    { asset: "platform_stone", at: [0, 0, 4.2] },
    { asset: "lamp_post", at: [-2.4, 0, 6.2] },
    { asset: "timetable", at: [3.6, 0, 6.5], turn: Math.PI },
  ],
};

const facingTheDriver = (place: Place): Place => ({ ...place, turn: place.turn - Math.PI / 2 });

export const STOP_POLES: readonly Scene[] = STOP_NAMES.flatMap((stop) => {
  const { track, at } = STOPS[stop];
  const place = facingTheDriver(aside(track, at, -6.4, 1.9));
  const part = (name: string, asset: string, turn: number): Scene => ({ ...place, name: `${name}_${stop}`, piece: { asset, at: [0, 0, 0] }, turn: place.turn + turn });
  return [part("pole", "stop_pole", 0), part("name", `name_${stop}`, 0), part("back", `name_${stop}`, Math.PI)];
});

export function dressings(): readonly Scene[] {
  return STOP_NAMES.flatMap((stop) =>
    [...DRESSING[stop], { asset: "tram_bench", at: BENCH, turn: TURNED }].map((piece, i): Scene => {
      const { track, at } = STOPS[stop];
      const [across, up, out]: Vec = piece.at;
      const place = aside(track, at, across, out);
      return { name: `${stop}_dressing${i}`, piece: { ...piece, at: [0, up, 0] }, x: place.x, z: place.z, turn: place.turn + (piece.turn ?? 0) };
    }),
  );
}
