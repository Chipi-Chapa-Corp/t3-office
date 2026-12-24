import { type Collider, createCollider, type OfficeLayout, type PlacedFurniture, placeSolids, raiseCollider, type SolidCatalog, WORLD_SCALE } from "@t3-office/protocol";
import { collideCellar } from "./cellar/cellarPlan.ts";
import { furnishCellar } from "./cellar/cellarFittings.ts";
import type { CityPlan } from "./cityPlan.ts";
import { ON_THE_STEPS } from "./florist/stands.ts";
import type { Garden } from "./gardener.ts";
import { collideSpaces } from "./halls.ts";
import { KEEPER_GIRTH } from "./keeper.ts";
import { ARCHWAY, BLOCK_Y, CHURCH_TOWER } from "./levels.ts";
import { parapetsOf } from "./lookout.ts";
import { findZones, furnishOffice, OfficePlan } from "./officePlan.ts";
import { POND } from "./parkLayout.ts";
import { planGround } from "./houses/groundPlan.ts";
import { fitsShed, planYard, roomBehind } from "./houses/yard.ts";
import { type Address, type Building, type Disc, inQuad, type Placement, type Quad, SHRUBS, type Stance, toWorldSpot } from "./plan.ts";
import { HOUSES } from "./houses/open/addresses.ts";
import { wallsOf } from "./houses/open/houseWalls.ts";
import { type Cover, HALL_COVERS, isLarge } from "./houses/large/hallCover.ts";
import { DOOR, hasShop, SHOP, type Shop } from "./shopPlan.ts";
import type { Shops } from "./shops.ts";
import { type SolidProp, WORLD_SOLIDS } from "./solids.generated.ts";

export const SOFT_PROPS: ReadonlySet<string> = new Set(["tulips_a", "tulips_b", "salvia", "echinacea", "allium", "yarrow", "sedum", "astilbe", "feather_reed", "moor_grass", "fern", "reeds", "lily", "rubber_duck", "balloon_canopy", "balloon_flame", "balloon_rope", "bunting", "string_lights", "laundry", "wild_grape", "tree_pit", "petal_drift", "sparrow", "sparrow_wing"]);
export const OVERHEAD_PROPS: ReadonlySet<string> = new Set(["ceiling_pipes", "cellar_joist", "neon_tube", "lever_handle", "lever_lamp", "mirror_ball", "party_can_0", "party_can_1", "party_can_2", "party_can_3", "speaker", "shop_bell", "paper_blind", "lamp_dome", "lamp_globe", "lamp_neon", "lantern_red", "chandelier", "hanging_fern", "plane_mobile", "window_box_red", "window_box_mixed", "wall_lantern", "projector", "wall_trim", "botanical_print", ...ON_THE_STEPS]);
export const DOOR_LEAVES: ReadonlySet<string> = new Set(["door_timber", "door_arches", "door_steel", "cellar_door"]);
export const LOOSE_PROPS: ReadonlySet<string> = new Set(["lantern", "pavement_menu", "small_plant", "teddy"]);
export const STEP_OVER = 0.36;
const REACH_BEYOND_EDGE = 2;
const CIVIC_PORCH = { front: 2.2, extraWidth: 0.4 } as const;
const STAIRS = { front: 3.1, share: 0.6 } as const;
const WALL_TOP = 6;
const FRONT_RELIEF = 0.14;
const CHURCH_SILL = 0.2;
const BACK_RELIEF = 0.1;
const SIDE_RELIEF = 0.05;

function isSolidProp(asset: string): asset is SolidProp {
  return asset in WORLD_SOLIDS;
}

function collide(placements: readonly Placement[], solids: SolidCatalog<string>): Collider[] {
  return placeSolids(
    placements.flatMap(({ asset, x, y, z, rotY, scale }) => {
      if (!(asset in solids)) return [];
      const [sx, sy, sz] = typeof scale === "number" ? [scale, scale, scale] : scale;
      return [{ model: asset, x, y, z, rotY, sx, sy, sz }];
    }),
    solids,
  );
}

export const collideProps = (placements: readonly Placement[], solids: SolidCatalog<string> = WORLD_SOLIDS): Collider[] => collide(placements.filter(({ asset }) => !LOOSE_PROPS.has(asset)), solids);
export const collideLoose = (placements: readonly Placement[]): Collider[] => collide(placements.filter(({ asset }) => LOOSE_PROPS.has(asset)), WORLD_SOLIDS);

function collideBlock(building: Building, x0: number, x1: number, back: number, front: number, top: number): Collider {
  const { x, z } = toWorldSpot(building, (x0 + x1) / 2, (back + front) / 2);
  return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (front - back) / 2 / WORLD_SCALE, top, building.rotY);
}

export function collideDoorway({ building, doorX }: Shop): Collider {
  return collideBlock(building, doorX - DOOR.w / 2, doorX + DOOR.w / 2, SHOP.front, FRONT_RELIEF, WALL_TOP);
}

function collideRoom({ building, halfWidth, back, doorX }: Shop): Collider[] {
  const { address } = building;
  const [half, passage] = [building.w / 2, DOOR.w / 2 - DOOR.jamb];
  const wall = (x0: number, x1: number, z0: number, z1: number) => collideBlock(building, x0, x1, z0, z1, address ? SHOP.height : WALL_TOP);
  return [
    ...(address ? collideOpenHouse(building, address) : []),
    wall(-half - SIDE_RELIEF, -halfWidth, -building.d, 0),
    wall(halfWidth, half + SIDE_RELIEF, -building.d, 0),
    wall(-half, half, -building.d - BACK_RELIEF, back),
    wall(-half, doorX - passage, SHOP.front, FRONT_RELIEF),
    wall(doorX + passage, half, SHOP.front, FRONT_RELIEF),
  ];
}

export function collideKeeper({ x, y, z }: Stance): Collider {
  return raiseCollider(createCollider(x / WORLD_SCALE, z / WORLD_SCALE, 0, 0, 1.75, 0, KEEPER_GIRTH / WORLD_SCALE), y - BLOCK_Y);
}

function collideBay(building: Building): Collider[] {
  const { bay } = planGround(building);
  if (!bay) return [];
  const { x, half, out } = bay;
  const wing = half + out / 2;
  return [collideBlock(building, x - half, x + half, 0, out + FRONT_RELIEF, WALL_TOP), collideBlock(building, x - wing, x + wing, 0, out / 2 + FRONT_RELIEF, WALL_TOP)];
}

function collideStoop(building: Building): Collider[] {
  const { stoop } = planGround(building);
  return [collideBlock(building, stoop.x - stoop.halfWidth, stoop.x + stoop.halfWidth, 0, stoop.front, stoop.top), ...collideBay(building)];
}

function collideOpenHouse(building: Building, address: Address): Collider[] {
  const { plan, tenants } = HOUSES[address];
  return [...wallsOf(building, plan, tenants), ...(plan.stair.from === "street" ? collideBay(building) : [])];
}

function collideCover(building: Building, { quad: { x0, x1, z0, z1 }, top, round }: Cover): Collider {
  const { x, z } = toWorldSpot(building, (x0 + x1) / 2, (z0 + z1) / 2);
  return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (x1 - x0) / 2 / WORLD_SCALE, (z1 - z0) / 2 / WORLD_SCALE, top, building.rotY, round / WORLD_SCALE);
}

function collideBuilding(building: Building): Collider[] {
  const { kind, w, d, sign, address } = building;
  if (address) return collideOpenHouse(building, address);
  if (isLarge(kind)) return HALL_COVERS[kind].map((cover) => collideCover(building, cover));
  if (kind === "skybridge") return [];
  if (kind === "gate") return [-1, 1].map((side) => collideBlock(building, Math.min(side * ARCHWAY.w, side * w) / 2, Math.max(side * ARCHWAY.w, side * w) / 2, -d - BACK_RELIEF, FRONT_RELIEF, WALL_TOP));
  if (kind === "church") {
    return [
      collideBlock(building, -w / 2 - CHURCH_SILL, w / 2 + CHURCH_SILL, -d - CHURCH_SILL, 0, WALL_TOP),
      collideBlock(building, -CHURCH_TOWER.half, CHURCH_TOWER.half, 0, CHURCH_TOWER.out, WALL_TOP),
      ...parapetsOf(building).map(({ across, out }) => collideBlock(building, ...across, ...out, WALL_TOP)),
    ];
  }
  const body = collideBlock(building, -w / 2, w / 2, -d - BACK_RELIEF, kind === "mural" ? 0 : FRONT_RELIEF, kind === "mural" ? 2.4 : WALL_TOP);
  if (kind === "civic") {
    const side = w / 2 + CIVIC_PORCH.extraWidth;
    return [
      collideBlock(building, -side, side, -d - CIVIC_PORCH.extraWidth, CIVIC_PORCH.front, 0.5),
      collideBlock(building, (-w * STAIRS.share) / 2, (w * STAIRS.share) / 2, CIVIC_PORCH.front, STAIRS.front, 0.42),
      body,
    ];
  }
  if (kind === "shop" && sign < 0) {
    return [body, ...collideStoop(building)];
  }
  return [body];
}

function collideShed(building: Building, buildings: readonly Building[]): Collider[] {
  if (building.kind !== "shop" || building.address) return [];
  const { shed } = planYard(building);
  return shed && fitsShed(roomBehind(building, buildings)) ? [collideBlock(building, -shed.x - shed.w / 2, -shed.x + shed.w / 2, -building.d - shed.d, -building.d, shed.h)] : [];
}

function collidePond({ x, z }: Disc): Collider {
  const { halfLength, halfWidth } = POND;
  return createCollider(x / WORLD_SCALE, z / WORLD_SCALE, (halfLength - halfWidth) / WORLD_SCALE, 0, 0.5, 0, halfWidth / WORLD_SCALE);
}

export function isSteppedOver({ asset, scale }: Placement): boolean {
  const height = typeof scale === "number" ? scale : scale[1];
  return isSolidProp(asset) && WORLD_SOLIDS[asset].every(({ top }) => top * height <= STEP_OVER);
}

export interface OutdoorSolids {
  readonly blocking: Float64Array;
  readonly shrubs: Float64Array;
  readonly stones: Float64Array;
}

export interface TownSolids extends OutdoorSolids {
  readonly parked: Float64Array;
}

const COLLIDER_SIZE = 11;

function packColliders(colliders: readonly Collider[]): Float64Array {
  const packed = new Float64Array(colliders.length * COLLIDER_SIZE);
  colliders.forEach(({ x, y, halfW, halfH, round, cos, sin, reachX, reachY, bottom, top }, i) => packed.set([x, y, halfW, halfH, round, cos, sin, reachX, reachY, bottom, top], i * COLLIDER_SIZE));
  return packed;
}

export function openColliders(packed: Float64Array): Collider[] {
  return Array.from({ length: packed.length / COLLIDER_SIZE }, (_, i) => {
    const at = (side: number) => packed[i * COLLIDER_SIZE + side]!;
    return { x: at(0), y: at(1), halfW: at(2), halfH: at(3), round: at(4), cos: at(5), sin: at(6), reachX: at(7), reachY: at(8), bottom: at(9), top: at(10) };
  });
}

const isWithin = (grounds: readonly Quad[], { x, z }: Placement) => grounds.some((ground) => inQuad(ground, x, z, REACH_BEYOND_EDGE));

type FurnishedShops = Pick<Shops, "list" | "halls" | "fittings" | "posts">;

export function collideOutdoors(city: CityPlan, garden: Garden, shops: FurnishedShops): TownSolids {
  const grounds = [city.walkable, ...city.quarters.map(({ ground }) => ground)];
  const bollards = city.gates.flatMap((gate) => gate.bollards);
  const props = [...city.placements, ...bollards, ...garden.placements];
  const { cellar } = city;
  const others = [
    ...collideCellar(cellar),
    ...collideStoop(cellar.building),
    ...collideProps(furnishCellar(cellar)).map((collider) => raiseCollider(collider, cellar.y - BLOCK_Y)),
    ...(garden.pond ? [collidePond(garden.pond)] : []),
  ];
  return { ...collideGrounds(grounds, props, city.buildings, shops, others, cellar.building), parked: packColliders(collideProps(city.parked.filter((car) => isWithin(grounds, car)))) };
}

export function collideGrounds(grounds: readonly Quad[], placements: readonly Placement[], buildings: readonly Building[], shops: FurnishedShops, others: readonly Collider[], dug: Building | null): OutdoorSolids {
  const props = placements.filter((placement) => isWithin(grounds, placement));
  const isShrub = ({ asset }: Placement) => SHRUBS.has(asset);
  const isBuildingInReach = ({ x, z, w }: Building) => grounds.some((ground) => inQuad(ground, x, z, w));
  const nearby = buildings.filter(isBuildingInReach);
  const rooms = shops.list.flatMap((shop, i) => (isBuildingInReach(shop.building) ? [{ shop, post: shops.posts[i]!, fittings: shops.fittings[i]!.map(({ placement }) => placement) }] : []));
  const standing = nearby.filter((building) => building !== dug);
  return {
    blocking: packColliders([
      ...collideProps(props.filter((prop) => !isShrub(prop) && !isSteppedOver(prop))),
      ...standing.filter((building) => !hasShop(building) && building.kind !== "hall").flatMap(collideBuilding),
      ...standing.flatMap((building) => collideShed(building, buildings)),
      ...rooms.flatMap(({ shop, post, fittings }) => [...collideRoom(shop), ...collideProps(fittings), ...(post ? [collideKeeper(post)] : [])]),
      ...shops.halls.flatMap((hall) => collideSpaces(hall, hall.plan.walls)),
      ...others,
    ]),
    shrubs: packColliders(collideProps(props.filter(isShrub))),
    stones: packColliders(collideProps(props.filter(isSteppedOver))),
  };
}

export function collideFurnishing(layout: OfficeLayout, furniture: readonly PlacedFurniture[]): Collider[] {
  const plan = new OfficePlan(layout);
  return collideProps(furnishOffice(plan, findZones(plan, furniture), furniture).placements);
}
