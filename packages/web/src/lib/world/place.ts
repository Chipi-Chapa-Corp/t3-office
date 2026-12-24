import { getOfficeExteriorBounds, getSkateparkBounds, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import type { PickupRoad } from "../vehicleRide.ts";
import { ANY_PITCH, cellarLevelAt, isInCellar, leastPitchOnSteps } from "./cellar/cellarPlan.ts";
import { type CityFrame, type CityPlan, GROUND_Y, planCity, surveyCity } from "./cityPlan.ts";
import { toQuad } from "./officePlan.ts";
import { type GroundPainter, inQuad, type Quad, type Room, UNPAINTED } from "./plan.ts";
import { ShopRooms } from "./shopRooms.ts";

export interface Footprint {
  readonly width: number;
  readonly depth: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export function frameCity(layout: OfficeLayout, { width, depth, centerX, centerZ }: Footprint): CityFrame {
  return {
    centerX,
    centerZ,
    halfW: width / 2,
    halfD: depth / 2,
    skatepark: toQuad(getSkateparkBounds(layout)),
    walkable: toQuad(getOfficeExteriorBounds(layout)),
    hallZ: (layout.hallwayRect.y + layout.hallwayRect.h / 2) * WORLD_SCALE,
  };
}

export class Place<Rooms extends ShopRooms = ShopRooms> {
  readonly skatepark: Quad;
  readonly #groundAt: (x: number, z: number) => number;

  constructor(
    frame: CityFrame,
    readonly plan: CityPlan,
    readonly shops: Rooms,
  ) {
    this.skatepark = frame.skatepark;
    this.#groundAt = surveyCity(frame, plan);
  }

  get pickupRoad(): PickupRoad {
    return this.plan.pickupRoad;
  }

  sampleGroundY(x: number, z: number): number {
    if (inQuad(this.skatepark, x, z, 0.5)) return GROUND_Y + 0.08;
    return cellarLevelAt(this.plan.cellar, x, z) ?? this.shops.roomAt(x, z)?.y ?? this.#groundAt(x, z);
  }

  isTiledAt(x: number, z: number): boolean {
    return cellarLevelAt(this.plan.cellar, x, z) !== null || this.shops.roomAt(x, z)?.decor.floor === "tiles";
  }

  isInWell(x: number, z: number): boolean {
    return cellarLevelAt(this.plan.cellar, x, z) !== null && !isInCellar(this.plan.cellar, x, z);
  }

  leastPitchAt(eye: { readonly x: number; readonly y: number; readonly z: number }, yaw: number): number {
    return this.isInWell(eye.x, eye.z) ? leastPitchOnSteps(this.plan.cellar, eye, yaw) : ANY_PITCH;
  }

  shelterAt(x: number, z: number): Room | null {
    return this.isInWell(x, z) ? this.plan.cellar : this.roomAt(x, z);
  }

  roomAt(x: number, z: number): Room | null {
    return isInCellar(this.plan.cellar, x, z) ? this.plan.cellar : this.shops.roomAt(x, z);
  }
}

export function planPlace(layout: OfficeLayout, footprint: Footprint, ground: GroundPainter = UNPAINTED): Place {
  const frame = frameCity(layout, footprint);
  const plan = planCity(frame, ground);
  return new Place(frame, plan, new ShopRooms(plan.buildings));
}
