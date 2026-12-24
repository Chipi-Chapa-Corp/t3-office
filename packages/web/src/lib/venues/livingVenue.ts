import { BODY_SLAB, type Collider, placeSolids, TOWN_SEAT } from "@t3-office/protocol";
import * as THREE from "three";
import type { BenchStore } from "../benchStore.ts";
import { ColliderField } from "../colliderField.ts";
import type { Skeleton } from "../people/skeleton.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import type { ThingHint } from "../things/thingHands.ts";
import type { KeeperPose } from "../world/keeper.ts";
import { type Fixture, KitBatch } from "../world/kitBatch.ts";
import { type Placement, type Stance, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { TownSeats } from "../world/seats.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import type { RoomLamp } from "../world/shopRooms.ts";
import { collideKeeper } from "../world/solids.ts";
import { glazeRoom } from "./panes.ts";
import type { Deed, Furnishing, Guest, LiveRoom, Moment, Piece, Ring, Room, Running } from "./venue.ts";
import type { OpenVenue } from "./venuePackage.ts";

const CARRIES = 14;
const THROUGH_THE_WALL = 0.3;
const ARM = 1.3;
const ABOVE_THE_SEAT = 1.35;
const PLAIN = 0xffffff;

export interface Visitor {
  readonly id: string;
  readonly spot: THREE.Vector3;
  readonly seat: string | null;
}

export interface VenueFrame extends Pick<Moment, "dt" | "clock" | "hour" | "day"> {
  readonly focus: THREE.Vector3;
  readonly visitors: readonly Visitor[];
  readonly selfId: string | null;
  readonly sounds: OfficeSoundEngine;
  readonly benches: BenchStore;
}

export function roomOf({ halfWidth, back, doorX, decor, building }: Shop): Room {
  return { halfWidth, back, front: SHOP.front, height: SHOP.height - SHOP.floor, doorX, paint: decor.paint, seed: building.seed };
}

export function standPiece(shop: Stance, { at: [across, up, out], turn = 0, scale = [1, 1, 1], ...piece }: Piece): Placement {
  return { ...piece, ...toWorldSpot(shop, across, out), y: shop.y + up, rotY: shop.rotY + turn, scale, isShadowless: true };
}

export function collidePieces(shop: Stance, pieces: readonly Piece[], solids: OpenVenue["solids"]): Collider[] {
  return pieces.flatMap((piece) => {
    const { x, y, z, rotY } = standPiece(shop, piece);
    const [sx, sy, sz] = piece.scale ?? [1, 1, 1];
    const raised = solids[piece.asset]!.map((shape) => ({ ...shape, bottom: shape.bottom + piece.at[1] / sy, top: shape.top + piece.at[1] / sy }));
    return placeSolids([{ model: "piece", x, y, z, rotY, sx, sy, sz }], { piece: raised.filter(({ top }) => top * sy > BODY_SLAB.from) });
  });
}

interface Direction {
  readonly spot: Stance;
  readonly pose: KeeperPose;
  bend(skeleton: Skeleton): void;
}

export class LivingVenue {
  readonly root = new THREE.Group();
  readonly post: Stance;
  readonly seats: TownSeats;
  readonly colliders: ColliderField;
  readonly #name: string;
  readonly #shop: Shop;
  readonly #fixtures: Fixture[];
  readonly #running: Running;
  readonly #lamps: RoomLamp[];
  readonly #keys: Furnishing["keys"];
  readonly #held = new Set<string>();
  #benches: BenchStore;
  #rung: { readonly ring: Ring; readonly at: Vec }[] = [];
  #deeds: Deed[] = [];
  #bends = new Map<string, (skeleton: Skeleton) => void>();
  #direction: Direction | null = null;

  constructor(name: string, shop: Shop, { venue, kit, solids }: OpenVenue, benches: BenchStore) {
    const room = roomOf(shop);
    const { pieces, moving, panes, seats, keys, keeper, lights } = venue.furnish(room);
    const placements = [...pieces, ...Object.values(moving)].map((piece) => standPiece(shop, piece));
    const batch = new KitBatch(kit, placements, "shop");
    this.#name = `${name}-${shop.building.seed}`;
    this.#shop = shop;
    this.#benches = benches;
    this.#keys = keys;
    this.#fixtures = [batch, glazeRoom(shop, panes)];
    this.#lamps = lights.map(({ at, ...light }) => ({ ...light, ...this.#toWorld(at) }));
    this.post = { ...this.#toWorld(keeper.at), rotY: shop.rotY + keeper.turn };
    this.seats = new TownSeats(placements, seats, `${TOWN_SEAT}${this.#name}-`);
    this.colliders = new ColliderField([...collidePieces(shop, pieces, solids), collideKeeper(this.post)]);
    this.root.add(...this.#fixtures.map(({ root }) => root));
    this.#running = venue.run(this.#open(room, batch, pieces.length, moving));
  }

  get lamps(): readonly RoomLamp[] {
    return this.#lamps;
  }

  get direction(): Direction | null {
    return this.#direction;
  }

  step({ dt, clock, hour, day, focus, visitors, selfId, sounds, benches }: VenueFrame): void {
    [this.#benches, this.#deeds, this.#bends, this.#direction] = [benches, [], new Map(), null];
    const guests = visitors.flatMap(({ id, spot, seat }): Guest[] => {
      const at = this.#inRoom(spot);
      return this.#isInside(at) ? [{ id, at, seat: this.#ownSeat(seat), isYou: id === selfId }] : [];
    });
    if (!guests.some(({ isYou, seat }) => isYou && seat)) this.#held.clear();
    this.#running.step({ dt, clock, hour, day, guests, held: this.#held });
    const listener = this.#inRoom(focus);
    const loudness = this.#isInside(listener) ? 1 : THROUGH_THE_WALL;
    for (const { ring, at } of this.#rung) {
      const volume = loudness * (1 - Math.hypot(at[0] - listener[0], at[1] - listener[1], at[2] - listener[2]) / CARRIES);
      if (volume > 0) sounds.play(ring, volume);
    }
    this.#rung = [];
  }

  deedNear(x: number, z: number): (Deed & { readonly hint: ThingHint }) | null {
    const { across, out } = toLocalSpot(this.#shop, x, z);
    const away = ({ at }: Deed) => Math.hypot(at[0] - across, at[2] - out);
    const nearest = this.#deeds.filter((deed) => away(deed) < ARM).toSorted((a, b) => away(a) - away(b))[0];
    if (!nearest) return null;
    const { x: worldX, y, z: worldZ } = this.#toWorld(nearest.at);
    return { ...nearest, hint: { at: [worldX, y, worldZ], keys: [["E", nearest.verb]] } };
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

  bend(guest: string, skeleton: Skeleton): void {
    this.#bends.get(guest)?.(skeleton);
  }

  dispose(): void {
    for (const fixture of this.#fixtures) fixture.dispose();
  }

  #open(room: Room, batch: KitBatch, still: number, moving: Readonly<Record<string, Piece>>): LiveRoom {
    const movers = new Map(Object.entries(moving).map(([mover, piece], i) => [mover, { index: still + i, piece }]));
    const inWorld = new THREE.Matrix4().makeRotationY(this.#shop.rotY).setPosition(this.#shop.x, this.#shop.y, this.#shop.z);
    const place = new THREE.Matrix4();
    const indexOf = (mover: string) => movers.get(mover)!.index;
    return {
      room,
      inWorld,
      notes: {
        read: (note) => this.#benches.get(`${this.#name}-${note}`),
        write: (note, text) => this.#benches.work(`${this.#name}-${note}`, text),
      },
      move: (mover, piece) => {
        const { index, piece: before } = movers.get(mover)!;
        if (piece.asset !== before.asset) batch.reshape(index, piece.asset);
        if (piece.tint !== before.tint) batch.signal(index, piece.tint ?? PLAIN, 0);
        batch.move(index, standPiece(this.#shop, piece));
        movers.set(mover, { index, piece });
      },
      pose: (mover, spot) => batch.pose(indexOf(mover), place.multiplyMatrices(inWorld, spot)),
      sculpt: (kit, asset) => {
        const sculpture = new KitBatch(kit, [standPiece(this.#shop, { asset, at: [0, 0, 0] })], "shop");
        this.root.add(sculpture.root);
        this.#fixtures.push(sculpture, { root: sculpture.root, dispose: () => kit.geometry.dispose() });
        return (spot) => sculpture.pose(0, place.multiplyMatrices(inWorld, spot));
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
        this.#direction = { spot: { ...this.#toWorld(at), rotY: this.#shop.rotY + pose.yaw }, pose, bend };
      },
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
    return { ...toWorldSpot(this.#shop, across, out), y: this.#shop.y + up };
  }

  #inRoom({ x, y, z }: THREE.Vector3): Vec {
    const { across, out } = toLocalSpot(this.#shop, x, z);
    return [across, y - this.#shop.y, out];
  }

  #isInside([across, , out]: Vec): boolean {
    return Math.abs(across) < this.#shop.halfWidth && out > this.#shop.back && out < SHOP.front;
  }
}
