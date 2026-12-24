import { type Collider, distanceToCollider, type Facing, type ThingRequest, type ThingSpot, WORLD_SCALE } from "@t3-office/protocol";
import { resolveCircleCollisions } from "../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../playerMotion.ts";
import type { OfficeSoundEngine } from "../soundEngine.ts";
import { moveSpot, type ThingAreas } from "./areas.ts";
import { specOf } from "./catalog.ts";
import { findSpot, type PlacingWorld } from "./placing.ts";
import { collideThing, restOn } from "./spots.ts";
import type { ThingRest, ThingSpec } from "./thing.ts";
import type { RestingThing, ThingStage } from "./thingStage.ts";
import type { ThingStore } from "./thingStore.ts";

const REACH = 1.3;
const FACING_COUNTS = 0.6;
const HINT_LINGERS_MS = 5_000;

export interface OwnBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly facing: Facing;
  readonly sittingOnId: string | null;
}

export interface HandsWorld extends PlacingWorld {
  readonly selfId: string;
  readonly self: OwnBody;
  readonly areas: ThingAreas;
  readonly isBusy: boolean;
}

export interface ThingHint {
  readonly keys: readonly (readonly [key: string, action: string])[];
  readonly at: readonly [number, number, number];
}

export class ThingHands {
  readonly #store: ThingStore;
  readonly #stage: ThingStage;
  readonly #send: (request: ThingRequest) => void;
  readonly #sounds: () => OfficeSoundEngine;
  #heldSince = 0;

  constructor(store: ThingStore, stage: ThingStage, send: (request: ThingRequest) => void, sounds: () => OfficeSoundEngine) {
    this.#store = store;
    this.#stage = stage;
    this.#send = send;
    this.#sounds = sounds;
  }

  pressUse(world: HandsWorld, rivalDistance: number): boolean {
    const held = this.#store.heldBy(world.selfId);
    if (!held) return this.#takeNearest(world, rivalDistance, true);
    if (held.isUsed) return this.putDown(world);
    const { beside } = specOf(held.id)!;
    this.#shift(world.self, beside, 1);
    this.#ask({ type: "use_thing", id: held.id, isUsed: true }, world);
    return true;
  }

  pressCarry(world: HandsWorld, rivalDistance: number): boolean {
    return this.#store.heldBy(world.selfId) ? this.putDown(world) : this.#takeNearest(world, rivalDistance, false);
  }

  putDown(world: HandsWorld): boolean {
    return this.#leave(world, ({ rests }) => rests.put, false);
  }

  drop(world: HandsWorld): void {
    this.#leave(world, ({ rests }) => rests.dropped, true);
  }

  hint(world: HandsWorld): ThingHint | null {
    const { self, selfId } = world;
    const held = this.#store.heldBy(selfId);
    if (held) {
      const { use } = specOf(held.id)!;
      if (performance.now() - this.#heldSince > HINT_LINGERS_MS) return null;
      const at = [self.x * WORLD_SCALE, 2.2, self.y * WORLD_SCALE] as const;
      return { at, keys: held.isUsed ? [["E", use.stop]] : [["E", use.start], ["Q", "Put down"]] };
    }
    const nearest = this.#nearest(world, Infinity);
    if (!nearest) return null;
    const { spec, spot } = nearest;
    return { at: [spot.at[0], spot.at[1] + 1.35, spot.at[2]], keys: [["E", spec.use.start], ["Q", "Take"]] };
  }

  #nearest({ self, isBusy }: HandsWorld, rivalDistance: number): RestingThing | null {
    if (isBusy) return null;
    let best: RestingThing | null = null;
    let least = Infinity;
    for (const thing of this.#stage.resting) {
      const [dx, dy] = [thing.spot.at[0] / WORLD_SCALE - self.x, thing.spot.at[2] / WORLD_SCALE - self.y];
      const away = Math.hypot(dx, dy);
      const gap = Math.min(...thing.colliders.map((collider) => distanceToCollider(collider, self.x, self.y))) * WORLD_SCALE;
      if (gap > REACH || away > rivalDistance) continue;
      const facing = (dx * Math.sin(self.angle) + dy * Math.cos(self.angle)) / Math.max(1, away);
      const score = gap - facing * FACING_COUNTS;
      if (score < least) [best, least] = [thing, score];
    }
    return best;
  }

  #takeNearest(world: HandsWorld, rivalDistance: number, isUsed: boolean): boolean {
    const thing = this.#nearest(world, rivalDistance);
    if (!thing) return false;
    const { id, spec, spot } = thing;
    const [x, , z] = spot.at;
    const [, qy, , qw] = spot.turn;
    this.#ask({ type: "take_thing", id, x: x / WORLD_SCALE, y: z / WORLD_SCALE, isUsed }, world);
    const { self } = world;
    [self.x, self.y, self.angle] = [x / WORLD_SCALE, z / WORLD_SCALE, 2 * Math.atan2(qy, qw)];
    if (!isUsed) this.#shift(self, spec.beside, -1);
    this.#sounds().playSitSound();
    return true;
  }

  #shift(self: OwnBody, [side, ahead]: ThingSpec["beside"], sign: 1 | -1): void {
    const [sin, cos] = [Math.sin(self.angle), Math.cos(self.angle)];
    self.x += (sign * (side * cos + ahead * sin)) / WORLD_SCALE;
    self.y += (sign * (ahead * cos - side * sin)) / WORLD_SCALE;
    self.vx = self.vy = 0;
  }

  #leave(world: HandsWorld, restOf: (spec: ThingSpec) => ThingRest, isForced: boolean): boolean {
    const { self, selfId, areas, colliders } = world;
    const held = this.#store.heldBy(selfId);
    if (!held) return false;
    const spec = specOf(held.id)!;
    const rest = restOf(spec);
    const from = { ...self };
    if (!held.isUsed) this.#shift(from, spec.beside, 1);
    const wish = { x: from.x * WORLD_SCALE, z: from.y * WORLD_SCALE, yaw: self.angle };
    const found = findSpot(spec, rest, wish, world);
    if (!found && !isForced) return true;
    const spot: ThingSpot = found ?? restOn(rest, { ...wish, y: world.groundAt(wish.x, wish.z), pitch: 0 });
    const { frame, origin } = areas.frameAt(spot.at[0], spot.at[2]);
    this.#ask({ type: "put_thing", id: held.id, frame, spot: moveSpot(spot, origin, -1) }, world);
    this.#stepAside(self, [...colliders, ...collideThing(spec.model, spot)]);
    this.#sounds().playStandSound();
    return true;
  }

  #stepAside(self: OwnBody, colliders: readonly Collider[]): void {
    const { x, y } = resolveCircleCollisions(self.x, self.y, PLAYER_COLLISION_RADIUS, colliders);
    self.x = x;
    self.y = y;
    self.vx = self.vy = 0;
  }

  #ask(request: ThingRequest, { selfId }: HandsWorld): void {
    this.#heldSince = performance.now();
    this.#store.expect(request, selfId);
    this.#send(request);
  }
}
