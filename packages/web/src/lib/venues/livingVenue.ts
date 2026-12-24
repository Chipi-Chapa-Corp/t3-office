import { type AvatarState, BODY_SLAB, type Collider, ELSEWHERE_X, placeSolids, raiseCollider, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { ColliderField } from "../colliderField.ts";
import { Cast } from "../elsewhere/cast.ts";
import type { ElsewhereGate } from "../elsewhere/gate.ts";
import type { Crowd } from "../people/crowd.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { Lamp } from "../render/lampVolume.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { BearerBody } from "../things/bearerBody.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { KeeperPose } from "../world/keeper.ts";
import { type Fixture, KitBatch } from "../world/kitBatch.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { type Placement, type Stance, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { TownSeats } from "../world/seats.ts";
import { behindWalls } from "../world/shopRooms.ts";
import { collideKeeper } from "../world/solids.ts";
import { glazeRoom } from "./panes.ts";
import { isWithin } from "./premises.ts";
import type { Deed, Furnishing, Guest, LiveRoom, Moment, Piece, Ring, Room, Running, Traveller } from "./venue.ts";
import type { OpenVenue } from "./venuePackage.ts";

const CARRIES = 14;
const THROUGH_THE_WALL = 0.3;
export const ARM = 1.3;
const REACHES = { down: 0.3, up: 2.2 } as const;
const TURNING_ROUND = 0.3;
const ABOVE_THE_SEAT = 1.35;
const PLAIN = 0xffffff;
const ELSEWHERE = ELSEWHERE_X * WORLD_SCALE;

export interface Visitor {
  readonly id: string;
  readonly name: string;
  readonly spot: THREE.Vector3;
  readonly yaw: number;
  readonly seat: string | null;
  readonly look: string;
  readonly skeleton: Skeleton;
  readonly elsewhere: AvatarState["elsewhere"];
}

export interface VenueFrame extends Pick<Moment, "dt" | "clock" | "hour" | "day"> {
  readonly focus: THREE.Vector3;
  readonly visitors: readonly Visitor[];
  readonly selfId: string | null;
  readonly sounds: OfficeSoundEngine;
  readonly benches: BenchStore;
  readonly crowd: Crowd;
  readonly gate: Pick<ElsewhereGate, "prepare" | "enter">;
}

export function standPiece(shop: Stance, { at: [across, up, out], turn = 0, scale = [1, 1, 1], ...piece }: Piece): Placement {
  return { ...piece, ...toWorldSpot(shop, across, out), y: shop.y + up, rotY: shop.rotY + turn, scale, isShadowless: true };
}

export function collidePieces(shop: Stance, pieces: readonly Piece[], solids: OpenVenue["solids"]): Collider[] {
  return pieces.flatMap((piece) => {
    const { x, y, z, rotY } = standPiece(shop, piece);
    const [sx, sy, sz] = piece.scale ?? [1, 1, 1];
    const storey = piece.at[1] < BODY_SLAB.to ? 0 : piece.at[1];
    const up = (piece.at[1] - storey) / sy;
    const raised = solids[piece.asset]!.map((shape) => ({ ...shape, bottom: shape.bottom + up, top: shape.top + up }));
    const colliders = placeSolids([{ model: "piece", x, y, z, rotY, sx, sy, sz }], { piece: raised.filter(({ top }) => top * sy > BODY_SLAB.from) });
    return storey === 0 ? colliders : colliders.map((collider) => ({ ...collider, bottom: storey, top: collider.top + storey }));
  });
}

interface Direction {
  readonly spot: Stance;
  readonly pose: KeeperPose;
  bend(skeleton: Skeleton): void;
}

interface Fitted {
  readonly furnishing: Furnishing;
  readonly placements: readonly Placement[];
  readonly batch: KitBatch;
  readonly glass: Fixture;
  readonly colliders: readonly Collider[];
}

export function* raiseVenue(name: string, stance: Stance, room: Room, { venue, kit, solids }: OpenVenue, benches: BenchStore): Generator<void, LivingVenue> {
  const furnishing = venue.furnish(room);
  const { pieces, moving, panes } = furnishing;
  const placements = [...pieces, ...Object.values(moving)].map((piece) => standPiece(stance, piece));
  yield;
  const batch = new KitBatch(kit, placements, "shop");
  yield;
  const glass = glazeRoom(stance, panes);
  yield;
  const colliders = collidePieces(stance, pieces, solids).map((collider) => raiseCollider(collider, stance.y - BLOCK_Y));
  yield;
  return new LivingVenue(name, stance, room, { furnishing, placements, batch, glass, colliders }, venue, benches);
}

export class LivingVenue {
  readonly root = new THREE.Group();
  readonly post: Stance | null;
  readonly seats: TownSeats;
  readonly colliders: ColliderField;
  readonly #name: string;
  readonly #stance: Stance;
  readonly #room: Room;
  readonly #fixtures: Fixture[];
  readonly #running: Running;
  readonly #lamps: Lamp[];
  readonly #keys: Furnishing["keys"];
  readonly #held = new Set<string>();
  readonly #cast = new Cast();
  readonly #inWorld: THREE.Matrix4;
  #gate: VenueFrame["gate"] | null = null;
  #benches: BenchStore;
  #rung: { readonly ring: Ring; readonly at: Vec }[] = [];
  #deeds: Deed[] = [];
  #bends = new Map<string, (skeleton: Skeleton, bearer: BearerBody) => void>();
  #direction: Direction | null = null;

  constructor(name: string, stance: Stance, room: Room, { furnishing, placements, batch, glass, colliders }: Fitted, venue: OpenVenue["venue"], benches: BenchStore) {
    const { pieces, moving, seats, keys, keeper, lights } = furnishing;
    this.#name = `${name}-${room.seed}`;
    this.#stance = stance;
    this.#inWorld = new THREE.Matrix4().makeRotationY(stance.rotY).setPosition(stance.x, stance.y, stance.z);
    this.#room = room;
    this.#benches = benches;
    this.#keys = keys;
    this.#fixtures = [batch, glass];
    this.#lamps = lights.map(({ at, ...light }) => ({ ...light, ...behindWalls({ ...stance, ...room }), ...this.#toWorld(at) }));
    this.post = keeper && { ...this.#toWorld(keeper.at), rotY: stance.rotY + keeper.turn };
    this.seats = new TownSeats(placements, seats, `${TOWN_SEAT}${this.#name}-`);
    this.colliders = new ColliderField([...colliders, ...(this.post ? [collideKeeper(this.post)] : [])]);
    this.root.add(...this.#fixtures.map(({ root }) => root));
    this.#running = venue.run(this.#open(batch, pieces.length, moving));
  }

  get lamps(): readonly Lamp[] {
    return this.#lamps;
  }

  get direction(): Direction | null {
    return this.#direction;
  }

  holds(spot: Pick<THREE.Vector3, "x" | "y" | "z">): boolean {
    return this.#isInside(this.#inRoom(spot));
  }

  step({ dt, clock, hour, day, focus, visitors, selfId, sounds, benches, crowd, gate }: VenueFrame): void {
    [this.#benches, this.#gate, this.#deeds, this.#bends, this.#direction] = [benches, gate, [], new Map(), null];
    const people = visitors.map(({ id, name, spot, yaw, seat }): Guest => ({ id, name, at: this.#inRoom(spot), facing: yaw - this.#stance.rotY - Math.PI, seat: this.#ownSeat(seat), isYou: id === selfId }));
    const guests = people.filter(({ at }) => this.#isInside(at));
    const passers = people.filter(({ at }) => !this.#isInside(at));
    if (!guests.some(({ isYou, seat }) => isYou && seat)) this.#held.clear();
    const away = visitors.flatMap(({ id, name, spot: { x, y, z }, yaw, elsewhere }): Traveller[] =>
      elsewhere ? [{ id, name, place: elsewhere.place, copy: elsewhere.copy, at: [x - ELSEWHERE, y, z], facing: yaw - Math.PI, seat: null, isYou: id === selfId }] : [],
    );
    this.#running.step({ dt, clock, hour, day, guests, passers, away, held: this.#held });
    const originals = new Map(visitors.map((visitor) => [visitor.id, visitor]));
    this.#cast.step(crowd, this.#inWorld, (guest) => originals.get(guest));
    const listener = this.#inRoom(focus);
    const loudness = this.#isInside(listener) ? 1 : THROUGH_THE_WALL;
    for (const { ring, at } of this.#rung) {
      const volume = loudness * (1 - Math.hypot(at[0] - listener[0], at[1] - listener[1], at[2] - listener[2]) / CARRIES);
      if (volume > 0) sounds.play(ring, volume);
    }
    this.#rung = [];
  }

  deedNear(feet: THREE.Vector3, facing: number): (Deed & { readonly hint: ThingHint; readonly away: number }) | null {
    if (!this.holds(feet)) return null;
    const [across, up, out] = this.#inRoom(feet);
    const ahead = facing - this.#stance.rotY;
    const away = ({ at }: Deed) => Math.hypot(at[0] - across, at[2] - out);
    const isAtHand = (deed: Deed) => away(deed) < ARM && deed.at[1] > up - REACHES.down && deed.at[1] < up + REACHES.up;
    const effort = (deed: Deed) => away(deed) + TURNING_ROUND * (1 - Math.cos(Math.atan2(deed.at[0] - across, deed.at[2] - out) - ahead));
    const nearest = this.#deeds.filter(isAtHand).toSorted((a, b) => effort(a) - effort(b))[0];
    if (!nearest) return null;
    const { x: worldX, y, z: worldZ } = this.#toWorld(nearest.at);
    return { ...nearest, away: away(nearest), hint: { at: [worldX, y, worldZ], keys: [["E", nearest.verb]] } };
  }

  hintInSeat(id: string): ThingHint | null {
    const seat = this.seats.get(id);
    const keys = this.#keysOf(id);
    return seat && keys.length > 0 ? { at: [seat.x, seat.floor + ABOVE_THE_SEAT, seat.z], keys: [...keys.map(({ label, verb }) => [label, verb] as const), ["E", "Stand up"]] } : null;
  }

  press(code: string, id: string): boolean {
    const isOurs = this.#keysOf(id).some((key) => key.code === code);
    if (isOurs) this.#held.add(code);
    return isOurs;
  }

  release(code: string): void {
    this.#held.delete(code);
  }

  bend(guest: string, skeleton: Skeleton, bearer: BearerBody): void {
    this.#bends.get(guest)?.(skeleton, bearer);
  }

  dispose(): void {
    this.#cast.dispose();
    for (const fixture of this.#fixtures) fixture.dispose();
  }

  #open(batch: KitBatch, still: number, moving: Readonly<Record<string, Piece>>): LiveRoom {
    const movers = new Map(Object.entries(moving).map(([mover, piece], i) => [mover, { index: still + i, piece }]));
    const place = new THREE.Matrix4();
    const indexOf = (mover: string) => movers.get(mover)!.index;
    return {
      room: this.#room,
      inWorld: this.#inWorld,
      notes: {
        read: (note) => this.#benches.get(`${this.#name}-${note}`),
        write: (note, text) => this.#benches.work(`${this.#name}-${note}`, text),
      },
      move: (mover, piece) => {
        const { index, piece: before } = movers.get(mover)!;
        if (piece.asset !== before.asset) batch.reshape(index, piece.asset);
        if (piece.tint !== before.tint) batch.signal(index, piece.tint ?? PLAIN, 0);
        batch.move(index, standPiece(this.#stance, piece));
        movers.set(mover, { index, piece });
      },
      pose: (mover, spot) => batch.pose(indexOf(mover), place.multiplyMatrices(this.#inWorld, spot)),
      sculpt: (kit, asset) => {
        const sculpture = new KitBatch(kit, [standPiece(this.#stance, { asset, at: [0, 0, 0] })], "shop");
        this.root.add(sculpture.root);
        this.#fixtures.push(sculpture, { root: sculpture.root, dispose: () => kit.geometry.dispose() });
        return (spot) => sculpture.pose(0, place.multiplyMatrices(this.#inWorld, spot));
      },
      signal: (mover, color, state) => batch.signal(indexOf(mover), color, state),
      show: (mover, isShown) => batch.setVisible(indexOf(mover), isShown),
      shine: (light, strength) => {
        this.#lamps[light] = { ...this.#lamps[light]!, strength };
      },
      play: (ring, at) => this.#rung.push({ ring, at }),
      offer: (deed) => this.#deeds.push(deed),
      bend: ({ id }, bend) => this.#bends.set(id, bend),
      direct: (at, pose, bend = () => undefined) => {
        this.#direction = { spot: { ...this.#toWorld(at), rotY: this.#stance.rotY + pose.yaw }, pose, bend };
      },
      hang: (fixture) => {
        const hook = new THREE.Group().add(fixture.root);
        this.#inWorld.decompose(hook.position, hook.quaternion, hook.scale);
        this.#fixtures.push(fixture);
        this.root.add(hook);
      },
      inRoom: (spot) => this.#inRoom(spot),
      cast: (key, figure) => this.#cast.set(key, figure),
      prepare: (place) => this.#gate?.prepare(place),
      enter: (place, copy) => this.#gate?.enter(place, copy, this.#stance),
    };
  }

  #keysOf(id: string): Furnishing["keys"][string] {
    const seat = this.#ownSeat(id);
    return (seat && this.#keys[seat.split("-")[0]!]) || [];
  }

  #ownSeat(id: string | null): string | null {
    const prefix = `${TOWN_SEAT}${this.#name}-`;
    return id?.startsWith(prefix) ? id.slice(prefix.length) : null;
  }

  #toWorld([across, up, out]: Vec): { readonly x: number; readonly y: number; readonly z: number } {
    return { ...toWorldSpot(this.#stance, across, out), y: this.#stance.y + up };
  }

  #inRoom({ x, y, z }: Pick<THREE.Vector3, "x" | "y" | "z">): Vec {
    const { across, out } = toLocalSpot(this.#stance, x, z);
    return [across, y - this.#stance.y, out];
  }

  #isInside([across, up, out]: Vec): boolean {
    const { deep, height, parts } = this.#room;
    return up > -deep && up < height && isWithin(parts, across, out);
  }
}
