import { type Perch, WORLD_SCALE } from "@t3-office/protocol";
import { STEP_UP_HEIGHT } from "../../collisions.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import type { Kit } from "../kitMesh.ts";
import type { Spot } from "../townPlan.ts";
import { DRIVER, GLAZING, sizeOf } from "./catalog.ts";
import { Deck } from "./deck.ts";
import type { Ride } from "./fleet.ts";

const CLIMBS = 0.35;
const GRIP = 5.5;
const SLIDES_DOWN = 3;
const BODY_RADIUS = PLAYER_COLLISION_RADIUS * WORLD_SCALE;
const REACH = 1;
const LOWEST_BUMPER = 0.2;
const STILL: Spot = [0, 0];

export interface Vehicle extends Ride {
  readonly id: string;
  readonly speed: number;
  readonly moved: Spot;
}

export interface Foothold extends Perch {
  readonly on: Vehicle;
  readonly height: number;
}

export interface Carried {
  readonly at: Spot;
  readonly turned: number;
  readonly moved: Spot;
}

const velocityOf = ({ yaw, speed }: Vehicle): Spot => [Math.sin(yaw) * speed, Math.cos(yaw) * speed];
const leaning = ({ y, pitch, roll }: Vehicle, ahead: number, side: number) => y - ahead * pitch + side * roll;
const hundredths = (metres: number) => Math.round(metres * 100) / 100;

function within({ x, z, yaw }: Vehicle, [toX, toZ]: Spot): Spot {
  const [dx, dz, sin, cos] = [toX - x, toZ - z, Math.sin(yaw), Math.cos(yaw)];
  return [dx * sin + dz * cos, dx * cos - dz * sin];
}

function outOf({ x, z, yaw }: Vehicle, [ahead, side]: Spot): Spot {
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  return [x + sin * ahead + cos * side, z + cos * ahead - sin * side];
}

export class Roofs {
  readonly #vehicles: readonly Vehicle[];
  readonly #decks = new Map<string, Deck>();
  #kit: Kit | null = null;

  constructor(vehicles: readonly Vehicle[]) {
    this.#vehicles = vehicles;
  }

  attach(kit: Kit): void {
    this.#kit = kit;
  }

  find({ vehicle }: Pick<Perch, "vehicle">): Vehicle | null {
    return this.#vehicles.find(({ id, isAway }) => id === vehicle && !isAway) ?? null;
  }

  placeOf(perch: Perch, on: Vehicle): Spot {
    return outOf(on, [perch.ahead, perch.side]);
  }

  under(at: Spot, feet: number, ridden: Vehicle | null): Foothold | null {
    let best: Foothold | null = null;
    for (const on of this.#near(at)) {
      if (on !== ridden && feet - on.y < LOWEST_BUMPER) continue;
      const [ahead, side] = within(on, at);
      const top = this.#deckOf(on.asset)?.heightAt(ahead, side) ?? 0;
      const height = leaning(on, ahead, side) + top;
      if (top === 0 || height > feet + (on === ridden ? CLIMBS : STEP_UP_HEIGHT) || height < (best?.height ?? -Infinity)) continue;
      best = { on, vehicle: on.id, ahead, side, height };
    }
    return best;
  }

  isStoodUpTo(on: Vehicle, feet: number): boolean {
    return feet - on.y > CLIMBS && this.#deckOf(on.asset) !== null;
  }

  keepOut(at: Spot, feet: number, ridden: Vehicle | null): Spot {
    return this.#near(at).filter((other) => other !== ridden && this.isStoodUpTo(other, feet)).reduce((spot, other) => {
      const inside = within(other, spot);
      const clear = this.#deckOf(other.asset)!.clear(inside, feet - other.y + STEP_UP_HEIGHT, BODY_RADIUS);
      return clear === inside ? spot : outOf(other, clear);
    }, at);
  }

  climb(on: Vehicle, to: Spot, feet: number): Spot {
    return this.#deckOf(on.asset)!.clear(to, feet - leaning(on, ...to) + CLIMBS, BODY_RADIUS);
  }

  #near([x, z]: Spot): readonly Vehicle[] {
    return this.#vehicles.filter((vehicle) => !vehicle.isAway && Math.hypot(vehicle.x - x, vehicle.z - z) < sizeOf(vehicle.asset).length / 2 + REACH);
  }

  #deckOf(asset: string): Deck | null {
    const known = this.#decks.get(asset);
    if (known || !this.#kit) return known ?? null;
    const kit = this.#kit;
    const deck = new Deck([asset, asset + GLAZING, asset + DRIVER].filter((name) => kit.idOf(name) !== undefined).map((name) => kit.trianglesOf(name)));
    this.#decks.set(asset, deck);
    return deck;
  }
}

export class RoofWalk {
  #hold: Foothold | null = null;
  #from: Spot = STILL;
  #velocity: Spot = STILL;
  #slide: Spot = STILL;
  #yaw = 0;

  get vehicle(): Vehicle | null {
    return this.#hold?.on ?? null;
  }

  get height(): number | null {
    return this.#hold?.height ?? null;
  }

  get perch(): Perch | null {
    return this.#hold && { vehicle: this.#hold.vehicle, ahead: hundredths(this.#hold.ahead), side: hundredths(this.#hold.side) };
  }

  settle(hold: Foothold | null): Spot {
    const left = this.#hold;
    this.#hold = hold;
    if (hold?.vehicle === left?.vehicle) return STILL;
    const [ownX, ownZ] = left ? [this.#velocity[0] + this.#slide[0], this.#velocity[1] + this.#slide[1]] : STILL;
    if (hold) {
      this.#from = [hold.ahead, hold.side];
      this.#yaw = hold.on.yaw;
      this.#velocity = velocityOf(hold.on);
      this.#slide = [-this.#velocity[0], -this.#velocity[1]];
    }
    return [ownX, ownZ];
  }

  carry(roofs: Roofs, feet: number, isGrounded: boolean, dt: number): Carried | null {
    const hold = this.#hold;
    if (!hold || hold.on.isAway || hold.on.id !== hold.vehicle) return null;
    const { on } = hold;
    const was = this.#velocity;
    this.#velocity = velocityOf(on);
    const pulled: Spot = [this.#slide[0] + was[0] - this.#velocity[0], this.#slide[1] + was[1] - this.#velocity[1]];
    const pace = Math.hypot(...pulled);
    const kept = isGrounded && pace > 0 ? Math.max(0, 1 - (GRIP * dt) / pace) : 1;
    this.#slide = [pulled[0] * kept, pulled[1] * kept];
    const [slideX, slideZ] = this.#slide;
    const [sin, cos] = [Math.sin(on.yaw), Math.cos(on.yaw)];
    const wanted: Spot = [hold.ahead + (slideX * sin + slideZ * cos) * dt, hold.side + (slideX * cos - slideZ * sin) * dt];
    const free = roofs.climb(on, wanted, feet);
    const [aheadBy, sideBy] = [free[0] - wanted[0], free[1] - wanted[1]];
    const push = Math.hypot(aheadBy, sideBy);
    const furthest = Math.hypot(wanted[0] - this.#from[0], wanted[1] - this.#from[1]) + SLIDES_DOWN * dt;
    const share = push > furthest ? furthest / push : 1;
    this.#from = [wanted[0] + aheadBy * share, wanted[1] + sideBy * share];
    const [ahead, side] = this.#from;
    const turned = on.yaw - this.#yaw;
    this.#yaw = on.yaw;
    this.#hold = { ...hold, ahead, side };
    return { at: outOf(on, this.#from), turned, moved: on.moved };
  }
}
