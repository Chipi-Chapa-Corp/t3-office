import { getOfficeExteriorBounds, getSkateparkBounds, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import type { PickupRoad } from "../vehicleRide.ts";
import { type CityFrame, type CityPlan, GROUND_Y, planCity, type Survey, surveyCity } from "./cityPlan.ts";
import { toQuad } from "./officePlan.ts";
import { type GroundPainter, inQuad, type Quad, UNPAINTED } from "./plan.ts";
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
    quarters: layout.quarters,
  };
}

export class Place<Rooms extends ShopRooms = ShopRooms> {
  readonly skatepark: Quad;
  protected readonly survey: ReturnType<typeof surveyCity>;
  readonly #groundAt: Survey;

  constructor(
    frame: CityFrame,
    readonly plan: CityPlan,
    readonly shops: Rooms,
  ) {
    this.skatepark = frame.skatepark;
    this.survey = surveyCity(frame);
    this.#groundAt = this.survey(plan);
  }

  get pickupRoad(): PickupRoad {
    return this.plan.pickupRoad;
  }

  sampleGroundY(x: number, z: number): number {
    if (inQuad(this.skatepark, x, z, 0.5)) return GROUND_Y + 0.08;
    return this.shops.roomAt(x, z)?.y ?? this.#groundAt(x, z);
  }
}

export function planPlace(layout: OfficeLayout, footprint: Footprint, ground: GroundPainter = UNPAINTED): Place {
  const frame = frameCity(layout, footprint);
  const plan = planCity(frame, ground);
  return new Place(frame, plan, new ShopRooms(plan.buildings));
}
