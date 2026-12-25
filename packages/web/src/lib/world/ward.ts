import { type Collider, distanceToCollider, TOWN_SEAT, WORLD_SCALE } from "@t3-office/protocol";
import { ColliderField } from "../colliderField.ts";
import { type Goal, goalsOn } from "../things/goals.ts";
import { Nets } from "../things/nets.ts";
import { stockOn } from "../things/stock.ts";
import type { ThingHome } from "../things/thing.ts";
import { canopiesOf } from "../weather/canopies.ts";
import type { Canopy } from "../weather/rainfall.ts";
import type { OpenHouses } from "./houses/open/openHouses.ts";
import { wadingDepth } from "./parkLayout.ts";
import type { Building, Disc, Placement } from "./plan.ts";
import { SEAT_POSES } from "./seatPoses.ts";
import { TownSeats } from "./seats.ts";
import type { Shops } from "./shops.ts";
import { collidePond, openColliders, type OutdoorSolids } from "./solids.ts";
import { Sways } from "./sways.ts";

const FULL_THICKNESS = 0.4;
const FOOT_REACH = 0.3;

export interface Outdoors {
  readonly buildings: readonly Building[];
  readonly placements: readonly Placement[];
  readonly things: readonly ThingHome[];
  readonly solids: OutdoorSolids;
  readonly pond: Disc | null;
  readonly indoors: readonly Placement[];
}

function near(field: ColliderField, x: number, z: number, reach: number): { readonly solid: Collider; readonly distance: number }[] {
  return field.around(x / WORLD_SCALE, z / WORLD_SCALE).flatMap((solid) => {
    const distance = distanceToCollider(solid, x / WORLD_SCALE, z / WORLD_SCALE) * WORLD_SCALE;
    return distance < reach ? [{ solid, distance }] : [];
  });
}

export class Ward {
  readonly buildings: readonly Building[];
  readonly colliders: readonly Collider[];
  readonly detours: readonly Collider[];
  readonly water: readonly Collider[];
  readonly placements: readonly Placement[];
  readonly outdoorThings: readonly ThingHome[];
  readonly things: readonly ThingHome[];
  readonly goals: readonly Goal[];
  readonly seats: TownSeats;
  readonly sways: Sways;
  readonly nets: Nets;
  readonly canopies: readonly Canopy[];
  readonly #shrubs: ColliderField;
  readonly #stones: ColliderField;
  readonly #pond: Disc | null;

  constructor(
    { buildings, placements, things, solids, pond, indoors }: Outdoors,
    readonly shops: Shops,
    readonly houses: OpenHouses,
  ) {
    const [blocking, shrubs, stones] = [solids.blocking, solids.shrubs, solids.stones].map(openColliders) as [Collider[], Collider[], Collider[]];
    this.colliders = blocking;
    this.water = pond ? [collidePond(pond)] : [];
    this.detours = [...shrubs, ...stones, ...this.water];
    this.#pond = pond;
    this.#shrubs = new ColliderField(shrubs);
    this.#stones = new ColliderField(stones);
    this.buildings = buildings;
    this.placements = placements;
    this.outdoorThings = [...things, ...stockOn(placements, shops.place)];
    this.things = [...this.outdoorThings, ...shops.wares];
    this.goals = goalsOn(placements, pond);
    this.seats = new TownSeats([...placements, ...shops.fittings.flat().map(({ placement }) => placement), ...indoors], SEAT_POSES, TOWN_SEAT + shops.place);
    this.sways = new Sways(placements);
    this.nets = new Nets(placements);
    this.canopies = canopiesOf(placements);
  }

  thicknessAt(x: number, z: number): number {
    const depths = near(this.#shrubs, x, z, 0).map(({ distance }) => -distance / FULL_THICKNESS);
    return Math.min(1, Math.max(0, ...depths));
  }

  footingAt(x: number, z: number): number {
    const heights = near(this.#stones, x, z, FOOT_REACH).map(({ solid, distance }) => solid.top * Math.min(1, 1 - distance / FOOT_REACH));
    return Math.max(0, ...heights) - wadingDepth(this.#pond, x, z);
  }
}
