import { type AvatarState, BODY_SLAB, type Collider, distanceToCollider, ELSEWHERE_X, placeSolids, raiseCollider, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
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
import { Shelves } from "../things/goods.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { ThingStage } from "../things/thingStage.ts";
import type { RaisedBlock } from "../world/architecture.ts";
import { KEEPER_GIRTH, type KeeperPose } from "../world/keeper.ts";
import { type Fixture, KitBatch, kitUniforms } from "../world/kitBatch.ts";
import { BLOCK_Y } from "../world/levels.ts";
import { type Placement, type Quad, type Stance, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { TownSeats } from "../world/seats.ts";
import { behindWalls } from "../world/shopRooms.ts";
import { Site } from "../world/site.ts";
import { collideKeeper } from "../world/solids.ts";
import { wrapTown } from "../world/townMesh.ts";
import { glazeRoom } from "./panes.ts";
import { isInside } from "./premises.ts";
import type { Deed, Errand, Furnishing, Guest, LiveRoom, Moment, Piece, Resident, Ring, Room, Running, Traveller } from "./venue.ts";
import type { OpenVenue } from "./venuePackage.ts";
import { type Spot, Ways } from "./ways.ts";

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
  readonly things: ThingStage;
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

function standWalls(stance: Stance, block: RaisedBlock): Fixture {
  const walls = wrapTown([block]);
  walls.root.position.set(stance.x, stance.y, stance.z);
  walls.root.rotation.y = stance.rotY;
  return walls;
}

function catchSun(stance: Stance, letSunIn: NonNullable<OpenVenue["venue"]["letSunIn"]>): Fixture {
  const site = new Site();
  site.clear(0, 0);
  const { x, y, z } = kitUniforms.uSunward.value;
  const facing = toLocalSpot({ x: 0, z: 0, rotY: stance.rotY }, x, z);
  letSunIn(site, { x: facing.across, y, z: facing.out });
  return standWalls(stance, { x: 0, z: 0, stone: site.stone.pack(), glass: site.glass.outline(), shade: site.shade.outline(), outdoors: [] });
}

function roomAround(stance: Stance, room: Room, within: Quad | undefined): Parameters<typeof behindWalls>[0] {
  if (!within) return { ...stance, ...room };
  const { x0, x1, z0, z1 } = within;
  return { ...stance, ...toWorldSpot(stance, (x0 + x1) / 2, z1), halfWidth: (x1 - x0) / 2, back: z0 - z1, height: room.height };
}

export interface Tenant {
  readonly resident: Resident;
  readonly ways: Ways;
}

function waysThrough(stance: Stance, { parts }: Room, colliders: ColliderField): Ways {
  const feet = stance.y - BLOCK_Y;
  return new Ways(parts, ([across, out]) => {
    const spot = toWorldSpot(stance, across, out);
    const [x, z] = [spot.x / WORLD_SCALE, spot.z / WORLD_SCALE];
    return colliders.around(x, z).every((collider) => collider.bottom > feet + BODY_SLAB.to || collider.top < feet + BODY_SLAB.from || distanceToCollider(collider, x, z) > KEEPER_GIRTH / WORLD_SCALE);
  });
}

interface Direction {
  readonly spot: Stance;
  readonly pose: KeeperPose;
  bend(skeleton: Skeleton): void;
}

interface Fitted {
  readonly tenant: Tenant | null;
  readonly furnishing: Furnishing;
  readonly placements: readonly Placement[];
  readonly batch: KitBatch;
  readonly shelves: Shelves;
  readonly around: readonly Fixture[];
  readonly colliders: readonly Collider[];
}

export function* raiseVenue(name: string, stance: Stance, room: Room, { venue, kit, solids, walls }: OpenVenue, benches: BenchStore): Generator<void, LivingVenue> {
  const furnishing = venue.furnish(room);
  const { pieces, moving, panes } = furnishing;
  const placements = [...pieces, ...Object.values(moving)].map((piece) => standPiece(stance, piece));
  yield;
  const batch = new KitBatch(kit, placements, "shop");
  const isInRoom = (x: number, z: number): boolean => {
    const { across, out } = toLocalSpot(stance, x, z);
    return isInside(room, [across, 0, out]);
  };
  const shelves = new Shelves(kit, isInRoom, name);
  shelves.add(placements, batch);
  yield;
  const around = [glazeRoom(stance, panes)];
  yield;
  if (walls) around.push(standWalls(stance, walls.block));
  yield;
  if (venue.letSunIn) around.push(catchSun(stance, venue.letSunIn));
  yield;
  const { x, y, z, rotY } = stance;
  const inner = walls ? placeSolids([{ model: "walls", x, y, z, rotY, sx: 1, sy: 1, sz: 1 }], { walls: walls.solids }) : [];
  const colliders = [...collidePieces(stance, pieces, solids), ...inner].map((collider) => raiseCollider(collider, y - BLOCK_Y));
  yield;
  const tenant = venue.resident ? { resident: venue.resident, ways: waysThrough(stance, room, new ColliderField(colliders)) } : null;
  if (tenant) yield* tenant.ways.survey();
  yield;
  return new LivingVenue(name, stance, room, { tenant, furnishing, placements, batch, shelves, around, colliders }, venue, benches);
}

export class LivingVenue {
  readonly root = new THREE.Group();
  readonly post: Stance | null;
  readonly seats: TownSeats;
  readonly colliders: ColliderField;
  readonly shelves: Shelves;
  readonly tenant: Tenant | null;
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
  #errand: Errand | null = null;

  constructor(name: string, stance: Stance, room: Room, { tenant, furnishing, placements, batch, shelves, around, colliders }: Fitted, venue: OpenVenue["venue"], benches: BenchStore) {
    const { pieces, moving, seats, keys, keeper, lights } = furnishing;
    this.#name = `${name}-${room.seed}`;
    this.shelves = shelves;
    this.#stance = stance;
    this.#inWorld = new THREE.Matrix4().makeRotationY(stance.rotY).setPosition(stance.x, stance.y, stance.z);
    this.#room = room;
    this.#benches = benches;
    this.#keys = keys;
    this.#fixtures = [batch, ...around];
    this.#lamps = lights.map(({ at, within, ...light }) => ({ ...light, ...behindWalls(roomAround(stance, room, within)), ...this.#toWorld(at) }));
    this.post = keeper && { ...this.#toWorld(keeper.at), rotY: stance.rotY + keeper.turn };
    this.seats = new TownSeats(placements, seats, `${TOWN_SEAT}${this.#name}-`);
    this.colliders = new ColliderField([...colliders, ...(this.post ? [collideKeeper(this.post)] : [])]);
    this.tenant = tenant;
    this.root.add(...this.#fixtures.map(({ root }) => root));
    this.#running = venue.run(this.#open(batch, pieces.length, moving));
  }

  get lamps(): readonly Lamp[] {
    return this.#lamps;
  }

  get direction(): Direction | null {
    return this.#direction;
  }

  get errand(): Errand | null {
    return this.#errand;
  }

  facing(turn: number): number {
    return this.#stance.rotY + turn;
  }

  floorAt([across, , out]: Vec): THREE.Vector3 {
    const { x, y, z } = this.#toWorld([across, 0, out]);
    return new THREE.Vector3(x, y, z);
  }

  spotOf(at: THREE.Vector3): Spot {
    const [across, , out] = this.#inRoom(at);
    return [across, out];
  }

  holds(spot: Pick<THREE.Vector3, "x" | "y" | "z">): boolean {
    return isInside(this.#room, this.#inRoom(spot));
  }

  step({ dt, clock, hour, day, focus, visitors, selfId, sounds, benches, crowd, gate }: VenueFrame): void {
    [this.#benches, this.#gate, this.#deeds, this.#bends, this.#direction] = [benches, gate, [], new Map(), null];
    const people = visitors.map(({ id, name, spot, yaw, seat }): Guest => ({ id, name, at: this.#inRoom(spot), facing: yaw - this.#stance.rotY - Math.PI, seat: this.#ownSeat(seat), isYou: id === selfId }));
    const guests = people.filter(({ at }) => isInside(this.#room, at));
    const passers = people.filter(({ at }) => !isInside(this.#room, at));
    if (!guests.some(({ isYou, seat }) => isYou && seat)) this.#held.clear();
    const away = visitors.flatMap(({ id, name, spot: { x, y, z }, yaw, elsewhere }): Traveller[] =>
      elsewhere ? [{ id, name, place: elsewhere.place, copy: elsewhere.copy, at: [x - ELSEWHERE, y, z], facing: yaw - Math.PI, seat: null, isYou: id === selfId }] : [],
    );
    this.#running.step({ dt, clock, hour, day, guests, passers, away, held: this.#held });
    const originals = new Map(visitors.map((visitor) => [visitor.id, visitor]));
    this.#cast.step(crowd, this.#inWorld, (guest) => originals.get(guest));
    const knocked = benches.get(`${this.#name}-door`);
    this.#errand = this.tenant?.resident.errandAt({ clock, hour, guests, knockedAt: knocked ? knocked.at / 1000 : -Infinity }) ?? null;
    const listener = this.#inRoom(focus);
    const loudness = isInside(this.#room, listener) ? 1 : THROUGH_THE_WALL;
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

  isBending(guest: string): boolean {
    return this.#bends.has(guest);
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
      isTaken: (asset) => this.shelves.misses(asset),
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
}
