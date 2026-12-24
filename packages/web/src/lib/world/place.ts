import { getOfficeExteriorBounds, getSkateparkBounds, type OfficeLayout, WORLD_SCALE } from "@t3-office/protocol";
import type { OpenGround } from "../audio/acoustics.ts";
import type { PickupRoad } from "../vehicleRide.ts";
import { ANY_PITCH, floorCellar, isBelowStreet, isInCellar, leastPitchOnSteps, moveWithCellar } from "./cellar/cellarPlan.ts";
import { type CityFrame, type CityPlan, GROUND_Y, type GroundSurvey, planCity, surveyCity } from "./cityPlan.ts";
import { Floors } from "./floors.ts";
import type { Hall } from "./halls.ts";
import { OpenHouses } from "./houses/open/openHouses.ts";
import { BLOCK_Y } from "./levels.ts";
import { toQuad } from "./officePlan.ts";
import { type GroundPainter, inQuad, type Quad, type Room, type Stance, UNPAINTED } from "./plan.ts";
import type { Shop } from "./shopPlan.ts";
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
  readonly houses: OpenHouses;
  readonly floors: Floors;
  protected readonly survey: ReturnType<typeof surveyCity>;
  readonly #ground: GroundSurvey;

  constructor(
    frame: CityFrame,
    readonly plan: CityPlan,
    readonly shops: Rooms,
  ) {
    this.skatepark = frame.skatepark;
    this.survey = surveyCity(frame);
    this.#ground = this.survey(plan);
    this.houses = OpenHouses.among(plan.buildings);
    this.floors = new Floors([floorCellar(plan.cellar), ...this.houses.planFloors(), ...shops.planFloors()], (x, z) => this.sampleGroundY(x, z));
  }

  get pickupRoad(): PickupRoad {
    return this.plan.pickupRoad;
  }

  sampleGroundY(x: number, z: number): number {
    if (inQuad(this.skatepark, x, z, 0.5)) return GROUND_Y + 0.08;
    return this.shops.roomAt(x, z)?.y ?? this.#ground.levelAt(x, z);
  }

  isTiledAt(x: number, z: number, y = BLOCK_Y): boolean {
    return isBelowStreet(this.plan.cellar, x, z, y) || this.premisesAt(x, z, y)?.decor.floor === "tiles";
  }

  protected premisesAt(x: number, z: number, y: number): Shop | Hall | null {
    return this.shops.premisesAt(x, z, y);
  }

  protected homeAt(x: number, z: number, y: number): Room | null {
    return this.houses.roomAt(x, z, y);
  }

  getGround(x: number, z: number, y = BLOCK_Y): OpenGround {
    if (this.isTiledAt(x, z, y)) return "stone";
    if (this.roomAt(x, z, y)) return "wood";
    return inQuad(this.skatepark, x, z) || this.isPavedAt(x, z) ? "stone" : "grass";
  }

  protected isPavedAt(x: number, z: number): boolean {
    return this.#ground.isPavedAt(x, z);
  }

  isInWell(x: number, z: number, y: number): boolean {
    return isBelowStreet(this.plan.cellar, x, z, y) && !isInCellar(this.plan.cellar, x, z, y);
  }

  leastPitchAt(eye: { readonly x: number; readonly y: number; readonly z: number }, yaw: number): number {
    return this.isInWell(eye.x, eye.z, eye.y) ? leastPitchOnSteps(this.plan.cellar, eye, yaw) : ANY_PITCH;
  }

  shelterAt(x: number, z: number, y: number): Room | null {
    return this.isInWell(x, z, y) ? this.plan.cellar : this.roomAt(x, z, y);
  }

  roomAt(x: number, z: number, y = BLOCK_Y): Room | null {
    return isInCellar(this.plan.cellar, x, z, y) ? this.plan.cellar : (this.premisesAt(x, z, y) ?? this.homeAt(x, z, y));
  }

  follow(before: Place, spot: Pick<Stance, "x" | "y" | "z">): Pick<Stance, "x" | "z"> {
    return this.houses.follow(before.houses, spot) ?? moveWithCellar(before.plan.cellar, this.plan.cellar, spot);
  }
}

export function planPlace(layout: OfficeLayout, footprint: Footprint, ground: GroundPainter = UNPAINTED): Place {
  const frame = frameCity(layout, footprint);
  const plan = planCity(frame, ground);
  return new Place(frame, plan, new ShopRooms(plan.buildings));
}
