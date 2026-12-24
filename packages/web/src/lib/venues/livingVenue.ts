import { BODY_SLAB, type Collider, placeSolids, TOWN_SEAT } from "@t3-office/protocol";
import type * as THREE from "three";
import { ColliderField } from "../colliderField.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { KitBatch } from "../world/kitBatch.ts";
import { type Placement, type Stance, toLocalSpot, toWorldSpot } from "../world/plan.ts";
import type { Vec } from "../world/sculptor.ts";
import { TownSeats } from "../world/seats.ts";
import { SHOP, type Shop } from "../world/shopPlan.ts";
import type { RoomLamp } from "../world/shopRooms.ts";
import { collideKeeper } from "../world/solids.ts";
import type { Moment, Piece, Ring, Room, Running } from "./venue.ts";
import type { OpenVenue } from "./venuePackage.ts";

const CARRIES = 14;
const THROUGH_THE_WALL = 0.3;

export interface VenueFrame extends Pick<Moment, "dt" | "clock" | "hour" | "day"> {
  readonly focus: THREE.Vector3;
  readonly walkers: readonly THREE.Vector3[];
  readonly sounds: OfficeSoundEngine;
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

export class LivingVenue {
  readonly post: Stance;
  readonly lamps: readonly RoomLamp[];
  readonly seats: TownSeats;
  readonly colliders: ColliderField;
  readonly #shop: Shop;
  readonly #batch: KitBatch;
  readonly #running: Running;
  #rung: { readonly ring: Ring; readonly at: Vec }[] = [];

  constructor(name: string, shop: Shop, { venue, kit, solids }: OpenVenue) {
    const room = roomOf(shop);
    const { pieces, moving, seats, keeper, lights } = venue.furnish(room);
    const movers = Object.keys(moving);
    const placements = [...pieces, ...Object.values(moving)].map((piece) => standPiece(shop, piece));
    const batch = new KitBatch(kit, placements, "shop");
    const toWorld = ([across, up, out]: Vec) => ({ ...toWorldSpot(shop, across, out), y: shop.y + up });
    this.#shop = shop;
    this.#batch = batch;
    this.post = { ...toWorld(keeper.at), rotY: shop.rotY + keeper.turn };
    this.lamps = lights.map(({ at, ...light }) => ({ ...light, ...toWorld(at) }));
    this.seats = new TownSeats(placements, seats, `${TOWN_SEAT}${name}-${shop.building.seed}-`);
    this.colliders = new ColliderField([...collidePieces(shop, pieces, solids), collideKeeper(this.post)]);
    this.#running = venue.run({
      room,
      move: (mover, piece) => batch.move(pieces.length + movers.indexOf(mover), standPiece(shop, piece)),
      play: (ring, at) => this.#rung.push({ ring, at }),
    });
  }

  get root(): THREE.Object3D {
    return this.#batch.root;
  }

  step({ dt, clock, hour, day, focus, walkers, sounds }: VenueFrame): void {
    const inRoom = ({ x, y, z }: THREE.Vector3): Vec => {
      const { across, out } = toLocalSpot(this.#shop, x, z);
      return [across, y - this.#shop.y, out];
    };
    const isInside = ([across, , out]: Vec) => Math.abs(across) < this.#shop.halfWidth && out > this.#shop.back && out < SHOP.front;
    this.#running.step({ dt, clock, hour, day, guests: walkers.map(inRoom).filter(isInside) });
    const listener = inRoom(focus);
    const loudness = isInside(listener) ? 1 : THROUGH_THE_WALL;
    for (const { ring, at } of this.#rung) {
      const volume = loudness * (1 - Math.hypot(at[0] - listener[0], at[1] - listener[1], at[2] - listener[2]) / CARRIES);
      if (volume > 0) sounds.play(ring, volume);
    }
    this.#rung = [];
  }

  dispose(): void {
    this.#batch.dispose();
  }
}
