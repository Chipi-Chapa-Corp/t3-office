import { designPlot, LARGE_HOUSES, OPEN_HOUSES, plotOf, type Trade } from "../houseRow.ts";
import { isAtLouvre } from "../houses/steam.ts";
import { LANE_Y, WALK_WIDTH } from "../levels.ts";
import { type Address, type Footing, type HallKind, type HouseStyle, padded, type Quad, toLocalSpot } from "../plan.ts";
import { quarterStops } from "../roads.ts";
import { isInShopsWay } from "../shopPlan.ts";
import { nearestOn, pointOn } from "../streets/path.ts";
import { spotOnLane } from "../streets/streets.ts";
import { ROAD_HALF, type Way } from "../streets/ways.ts";
import { THEME } from "../theme.ts";
import type { Spot, TownPlan } from "../townPlan.ts";
import { CARS } from "../vehicles/catalog.ts";
import { besideWay, type Edge, layBand, paintBand } from "./bands.ts";

const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];

export interface QuarterPlot extends Footing {
  readonly name: string;
  readonly w: number;
  readonly d: number;
  readonly floors: number;
  readonly style: HouseStyle;
  readonly trade: Trade | null;
  readonly address?: Address;
  readonly hall?: HallKind;
}

const PLOTS: readonly QuarterPlot[] = [
  { name: "Shoes", x: -10.1, z: 52, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "terrace", trade: null },
  { name: "Coffee roaster", x: -10.1, z: 60.42, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "canal", trade: "CAFÉ" },
  { name: "Spices", x: -10.1, z: 68.84, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "painted", trade: "DELI" },
  { name: "Market hall", x: -10.1, z: 113, rotY: EAST, w: 24, d: 34, floors: 2, style: "loft", trade: null, hall: "market_hall" },
  { name: "Bistro", x: -10.14, z: 129.6, rotY: 1.56, w: 8.4, d: 12, floors: 3, style: "terrace", trade: "PIZZA" },
  { name: "Hairdresser", x: -11.51, z: 140.67, rotY: 1.32, w: 8.4, d: 12, floors: 3, style: "painted", trade: "BARBER" },
  { name: "Optician", x: -16.37, z: 151.76, rotY: 1, w: 8.4, d: 12, floors: 3, style: "deco", trade: null },
  { name: "Chocolate", x: -26.94, z: 163.82, rotY: 0.79, w: 11, d: 14, floors: 4, style: "boulevard", trade: "BAKERY" },
  { name: "Sushi bar", x: -34.63, z: 171.71, rotY: 0.81, w: 11, d: 14, floors: 3, style: "canal", trade: "RAMEN" },
  { name: "Restaurant", x: -41.86, z: 181.22, rotY: 1.01, w: 13, d: 13, floors: 4, style: "boulevard", trade: "PIZZA" },
  { name: "Supermarket", x: 7.5, z: 63, rotY: WEST, w: 30, d: 22, floors: 2, style: "loft", trade: null },
  { name: "Workshops", x: 7.5, z: 83.4, rotY: WEST, w: 10, d: 26, floors: 2, style: "loft", trade: null },
  { name: "Shopping centre", x: 10.5, z: 130, rotY: WEST, w: 40, d: 30, floors: 3, style: "boulevard", trade: "THE LANTERN" },
  { name: "Department store", x: 4.5, z: 165, rotY: WEST, w: 24, d: 26, floors: 4, style: "deco", trade: null },
  { name: "Town hall", x: -6, z: 188, rotY: NORTH, w: 30, d: 19.5, floors: 4, style: "boulevard", trade: null },
  { name: "Bookshop", x: 17.4, z: 188, rotY: NORTH, w: 16, d: 16, floors: 3, style: "terrace", trade: "BOOKS" },
  { name: "Post office", x: 32.8, z: 207.5, rotY: SOUTH, w: 14, d: 14, floors: 3, style: "terrace", trade: null },
  { name: "Mile flats 1", x: -68, z: 48, rotY: NORTH, w: 24, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Mile flats 6", x: -94.1, z: 48, rotY: NORTH, w: 27.8, d: 12, floors: 4, style: "loft", trade: null },
  { name: "Mile flats 4", x: 43, z: 164, rotY: EAST, w: 22, d: 12, floors: 5, style: "boulevard", trade: null },
  { name: "Mile flats 5", x: 43, z: 184.2, rotY: EAST, w: 18, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Watchmaker", x: -51.3, z: 48, rotY: NORTH, w: 9, d: 12, floors: 3, style: "canal", trade: "ANTIQUES" },
  { name: "Pharmacy", x: -41.6, z: 48, rotY: NORTH, w: 10, d: 12, floors: 3, style: "painted", trade: "PHARMACY" },
  { name: "Pet shop", x: -31.4, z: 48, rotY: NORTH, w: 10, d: 12, floors: 3, style: "timber", trade: "PETS" },
  { name: "Mile flats 2", x: -48, z: 113, rotY: EAST, w: 24, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Record shop", x: -45, z: 97.5, rotY: SOUTH, w: 10, d: 12, floors: 3, style: "loft", trade: "RECORDS" },
  { name: "Laundry", x: -76.7, z: 101, rotY: NORTH, w: 10.6, d: 12, floors: 3, style: "painted", trade: "LAUNDRY" },
  { name: "Vet", x: -65.7, z: 101, rotY: NORTH, w: 11, d: 12, floors: 3, style: "terrace", trade: null },
  { name: "Travel agency", x: -91.79, z: 207.5, rotY: SOUTH, w: 10, d: 13, floors: 3, style: "canal", trade: null },
  { name: "Second hand", x: -81.78, z: 207.5, rotY: SOUTH, w: 10, d: 13, floors: 3, style: "timber", trade: "ANTIQUES", address: "second_hand" },
  { name: "Mile flats 3", x: -66.78, z: 207.5, rotY: SOUTH, w: 20, d: 12, floors: 4, style: "boulevard", trade: null },
  { name: "Mile flats 7", x: -75, z: 171, rotY: NORTH, w: 26, d: 12, floors: 4, style: "loft", trade: null },
];
const HALLS = [{ plot: "hall:POTTERY", x: -10.1, z: 77.26, rotY: EAST }] as const;

const WIDEST_GABLE = 12;
const BLOCK = { north: 46, south: 212, east: 46, corner: 7.2 } as const;
const BAY = { width: 2.7, depth: 5 } as const;
const TAKEN = 0.62;
const BUILDING_SITE = { x0: -37.1, x1: -10.1, z0: 81.6, z1: 97.4 } as const;
const FENCE = 3;
const PANEL = 3.25;
const SKYLINE = {
  south: 219.3,
  fronts: [[52, -38.2], [-47.4, -108.2], [-117.4, -160]],
  behind: [[52, -38.2], [-47.4, -66.5], [-89.5, -108.2], [-117.4, -160]],
  west: [[208, 192], [191.5, 179], [178.5, 166], [165.5, 134.5], [134, 110], [109.5, 78.5], [78, 66], [65.5, 52], [51.5, 26]],
} as const;
const STREET_STEP = 13;
const LAMP_AFTER_TREE = 4.3;
const BIKE_PAINTS = [0xe0a63a, 0x3f8f8a, 0xc4553f, 0x5b7fa8] as const;
const AT_WALL = [{ asset: "milk_round", room: 0.3 }, { asset: "painters_ladder", room: 0.95 }, { asset: "flower_buckets", room: 0.55 }] as const;
const ALONG_WALL = [0.42, 0.5, 0.2, 0.86] as const;
const SHELTER_ROOM = { across: 2.2, along: 3.6 } as const;
const TREES = ["oak_a", "birch", "cherry", "maple"] as const;
const ISLAND = { half: 1, fromEnds: 8 } as const;

export function layTheMile(town: TownPlan, [main, ring]: readonly Way[]): void {
  const { wi, so } = town.lines;
  const at = (x: number, z: number): Spot => [wi + x, so + z];
  const area = (x0: number, x1: number, z0: number, z1: number): Quad => ({ x0: wi + x0, x1: wi + x1, z0: so + z0, z1: so + z1 });
  const [north, south] = [so + BLOCK.north, so + BLOCK.south];
  const east: Edge = (z) => {
    const intoCorner = Math.max(0, north + BLOCK.corner - z, z - south + BLOCK.corner);
    return wi + BLOCK.east - BLOCK.corner + Math.sqrt(Math.max(0, BLOCK.corner ** 2 - intoCorner ** 2));
  };
  town.band(layBand(north, south, besideWay(ring!, 1, -WALK_WIDTH), besideWay(main!, -1, -WALK_WIDTH)));
  town.band(layBand(north, south, besideWay(main!, 1, -WALK_WIDTH), east));

  for (const { trade, style, floors, w, d, x, z, rotY, address, hall } of PLOTS) {
    const design = { ...designPlot(plotOf(style, trade), town.rnd), ...(address && OPEN_HOUSES[address]), ...(hall && LARGE_HOUSES[hall]) };
    town.build({ ...design, x: wi + x, z: so + z, rotY, w, d, floors, roof: w > WIDEST_GABLE ? "flat" : design.roof });
  }
  for (const { plot, x, z, rotY } of HALLS) town.build({ ...designPlot(plot, town.rnd), x: wi + x, z: so + z, rotY });

  lineMainStreet(town, main!);
  lineLanes(town, ring!, at);
  layTownHallSquare(town, main!, at);
  layBakersCourt(town, area(-56, -26, 63, 80));
  layBeerGarden(town, area(-58, -40, 127, 156));
  layPlayPark(town, besideWay(ring!, 1, 0.6), area(-80, -62, 117, 166));
  layGreens(town, besideWay(ring!, 1, 0.6), besideWay(main!, -1, 2.4));
  layForecourts(town, at, area);
  layLoadingYard(town, at, area(30.5, 43, 49, 77));
  park(town, area(4.6, 43, 89.4, 109));
  park(town, area(-80.6, -58, 64, 96));
  town.surfaces.rect(area(-100, -80.6, 77, 83), LANE_Y, "asphalt", THEME.asphalt);
  for (const [x, z0, z1] of [[3.6, 89.8, 96], [3.6, 102, 108.6], [43.7, 89.8, 95.6], [43.7, 102.4, 108.6], [-81.2, 64.4, 76.4], [-81.2, 83.6, 95.6]] as const) town.hedge(at(x, z0), at(x, z1));
  fenceSite(town, area(BUILDING_SITE.x0, BUILDING_SITE.x1, BUILDING_SITE.z0, BUILDING_SITE.z1));

  town.lane([at(-9.5, 99.05), at(-86, 99.05)], 2.4);
  for (const x of [-22, -36, -51, -66, -81]) town.lamp(...at(x, 97.9));
  town.overhead("string_lights", at(-44.1, 101), at(-44.1, 97.5));
  layEdges(town, besideWay(ring!, -1, 0.5), at);
}

function isClear({ buildings }: TownPlan, x: number, z: number, room: number): boolean {
  return buildings.every((house) => {
    const { across, out } = toLocalSpot(house, x, z);
    return Math.abs(across) > house.w / 2 + room || out > room || out < -house.d - room;
  });
}

function layEdges(town: TownPlan, west: Edge, at: (x: number, z: number) => Spot): void {
  const { so } = town.lines;
  for (const [storey, behind] of [0, 16, 32].entries()) {
    const south = SKYLINE.south + behind;
    for (const [from, to] of storey === 0 ? SKYLINE.fronts : SKYLINE.behind) town.skyline(at(from, south), at(to, south), storey, 1);
    for (const [from, to] of SKYLINE.west) town.skyline([west(so + from) - behind, so + from], [west(so + to) - behind, so + to], storey, 1);
  }
  for (const [name, x, z] of [["SOUTH END", -42.8, 226], ["SOUTH END", -112.8, 226], ["OLD TOWN", -115.2, 37]] as const) town.gate(name, ...at(x, z), SOUTH);
  town.landmark("minster", ...at(-78, 234), NORTH, 17, 30, 0xa05a45);
  for (let z = 208, planted = 0; z > 26; z -= 3) {
    const spot: Spot = [west(so + z) - 2.6, so + z];
    if (!isClear(town, ...spot, 1.4)) continue;
    town.put(TREES[planted % TREES.length]!, ...spot, z, 0.85);
    planted += 1;
  }
}

function layGreens(town: TownPlan, ring: Edge, main: Edge): void {
  const { wi, so } = town.lines;
  const till = (x: number): Edge => () => wi + x;
  const greens: readonly (readonly [z0: number, z1: number, west: Edge, east: Edge, trees: number])[] = [
    [62, 76, ring, till(-81.8), 4],
    [84, 97.4, ring, till(-81.8), 3],
    [100.8, 116, ring, till(-83), 3],
    [168, 183.4, ring, till(-89.4), 3],
    [184.6, 193.6, ring, till(-57), 7],
    [190, 206, till(-55.8), main, 3],
    [195, 206.4, ring, till(-97.8), 3],
    [128, 149, till(-38.6), till(-29.6), 4],
    [81.4, 97, till(-57), till(-51), 3],
    [111, 149.4, till(41.2), till(44.2), 5],
    [78.6, 88.4, till(34.2), till(44.2), 4],
  ];
  for (const [north, south, west, east, trees] of greens) {
    paintBand(town.surfaces, layBand(so + north, so + south, west, east), LANE_Y, "lawn", THEME.lawn);
    const isLong = south - north > east(so + north) - west(so + north);
    for (let i = 0; i < trees; i += 1) {
      const [along, across] = [(i + 0.5) / trees, i % 2 ? 0.34 : 0.66];
      const z = so + north + (south - north) * (isLong ? along : across);
      const [from, to] = [west(z), east(z)];
      town.put(TREES[(i + trees) % TREES.length]!, from + (to - from) * (isLong ? across : along), z, i * 1.3, 0.8 + (i % 3) * 0.08);
    }
  }
}

function layForecourts(town: TownPlan, at: (x: number, z: number) => Spot, area: (x0: number, x1: number, z0: number, z1: number) => Quad): void {
  for (const forecourt of [area(3.6, 7.4, 48.6, 88.4), area(3.6, 10.4, 110.6, 149.4)]) town.surfaces.rect(forecourt, LANE_Y, "herringbone", THEME.cobble);
  town.put("stall_fruit", ...at(5.8, 54), WEST);
  town.put("stall_flowers", ...at(5.8, 59.5), WEST);
  town.parkBikes("mile-market", ...at(6.2, 65.5), EAST);
  for (const z of [115.5, 144.5]) {
    town.tree("plane", ...at(6.8, z), z, 0.95);
    for (const [dz, rotY] of [[-2.6, SOUTH], [2.6, NORTH]] as const) town.put("bench", ...at(6.8, z + dz), rotY);
  }
  for (const z of [122, 138]) {
    town.plant(...at(4.6, z), EAST);
    for (const dz of [-2, 2]) {
      town.put("cafe_set", ...at(7.8, z + dz), z + dz);
      town.put("parasol", ...at(7.8, z + dz), z);
    }
  }
  town.parkBikes("mile-centre", ...at(9.3, 114), EAST);
}

function layLoadingYard(town: TownPlan, at: (x: number, z: number) => Spot, yard: Quad): void {
  town.surfaces.rect(yard, LANE_Y, "asphalt", THEME.asphalt);
  for (const [z0, z1] of [[49.4, 59.6], [66.4, 77]] as const) town.hedge(at(43.7, z0), at(43.7, z1));
  town.park("car_baker", ...at(33.4, 56), WEST);
  town.park("car_camper", ...at(33.4, 70), WEST);
  for (const z of [51, 60, 74.6]) town.put("fruit_crates", ...at(31.2, z), EAST);
  for (const z of [61.4, 65]) town.lamp(...at(31.4, z), EAST);
}

function liveOnKerb(town: TownPlan, turn: number, along: Footing, beside: Footing, isFree: (spot: Footing) => boolean): void {
  if (turn % 3 === 0 && isFree(along)) town.put("parked_cargo_bike", along.x, along.z, along.rotY + EAST, 1, { tint: BIKE_PAINTS[(turn / 3) % BIKE_PAINTS.length]! });
  if (turn % 3 === 1 && isFree(beside)) town.put("parcel_delivery", beside.x, beside.z, beside.rotY);
  if (turn % 3 === 2 && isFree(beside)) town.put("cafe_set", beside.x, beside.z, beside.rotY + EAST);
}

function liveAtWall(town: TownPlan, turn: number, standAt: (share: number, out: number) => Footing, isFree: (spot: Footing) => boolean): void {
  const { asset, room } = AT_WALL[turn % AT_WALL.length]!;
  for (const share of ALONG_WALL) {
    const spots = Array.from({ length: 40 }, (_, i) => standAt(share, WALK_WIDTH + 0.4 + i * 0.1));
    const wall = spots.findIndex(({ x, z }) => !isClear(town, x, z, room));
    const [spot, street] = [spots[wall - 1], spots[0]!];
    if (!spot || !isFree(spot) || town.buildings.some((house) => isAtLouvre(house, spot.x, spot.z))) continue;
    return town.put(asset, spot.x, spot.z, Math.atan2(street.x - spot.x, street.z - spot.z));
  }
}

function lineMainStreet(town: TownPlan, { centre }: Way): void {
  const { wi, so } = town.lines;
  const [from, to] = [nearestOn(centre, wi - ROAD_HALF, so + 52), nearestOn(centre, wi - 42.8, so + 206)];
  const shelters = quarterStops(town.lines).map(({ shelter }) => shelter);
  for (const side of [-1, 1]) {
    const stand = (along: number, fromKerb: number) => ({ ...spotOnLane(centre, along, side * (ROAD_HALF + fromKerb)), rotY: pointOn(centre, along).yaw + side * EAST });
    const isFree = ({ x, z }: { readonly x: number; readonly z: number }) => !isInShopsWay(town.entrances, x, z) && town.buildings.every((house) => Math.hypot(house.x - x, house.z - z) > 2) && shelters.every((shelter) => Math.abs(shelter.x - x) > SHELTER_ROOM.across || Math.abs(shelter.z - z) > SHELTER_ROOM.along);
    for (let i = 0, along = from + (side > 0 ? 1 : 5); along < to; i += 1, along += STREET_STEP) {
      const lamp = stand(along + LAMP_AFTER_TREE, 0.4);
      town.lamp(lamp.x, lamp.z, lamp.rotY);
      const tree = stand(along, WALK_WIDTH + 0.9);
      if (isFree(tree)) town.tree(i % 3 === 2 ? "robinia" : "linden", tree.x, tree.z, i * 2.1, 0.76 + (i % 4) * 0.05);
      liveOnKerb(town, i + (side > 0 ? 1 : 0), stand(along + STREET_STEP * 0.18, 0.95), stand(along + STREET_STEP * 0.87, 1.35), isFree);
      liveAtWall(town, i * 2 + (side > 0 ? 1 : 0), (share, out) => stand(along + STREET_STEP * share, out), isFree);
      const cover = stand(along + STREET_STEP * 0.5, 1.1);
      if (i % 2 && isFree(cover)) town.put("manhole_cover", cover.x, cover.z, cover.rotY, 1, { isShadowless: true });
      const beside = stand(along + STREET_STEP * 0.62, WALK_WIDTH + 0.7);
      if (!isFree(beside)) continue;
      if (i % 2) town.put("bench", beside.x, beside.z, beside.rotY);
      else town.plant(beside.x, beside.z, beside.rotY, 0.8);
      if (i % 4 === 1) {
        const bin = stand(along + STREET_STEP * 0.62 + 1.6, WALK_WIDTH + 0.7);
        town.put("litter_bin", bin.x, bin.z, bin.rotY);
      }
    }
  }
}

function lineLanes(town: TownPlan, ring: Way, at: (x: number, z: number) => Spot): void {
  const { so } = town.lines;
  const ringKerb = besideWay(ring, 1, 0.4 - WALK_WIDTH);
  for (let x = -104; x < 40; x += 12) if (Math.abs(x + ROAD_HALF) > 7) town.lamp(...at(x, 46.4));
  for (let z = 56; z < 206; z += 12) town.lamp(...at(45.6, z), EAST);
  for (let z = 56; z < 206; z += 15) if (Math.abs(z - 80) > 5) town.lamp(ringKerb(so + z), so + z, WEST);
  for (let x = -100; x < 40; x += 12) {
    if (Math.abs(x + 42.8) <= 7) continue;
    town.lamp(...at(x, 211.6), NORTH);
    const [treeX, treeZ] = at(x + 6, 209.6);
    if (Math.abs(x + 48.8) > 7 && !isInShopsWay(town.entrances, treeX, treeZ) && town.buildings.every((house) => Math.hypot(house.x - treeX, house.z - treeZ) > 3)) town.tree("robinia", treeX, treeZ, x, 0.7);
  }
  for (const [x, z] of [[-ROAD_HALF, 43.2], [-42.8, 214.8]] as const) {
    for (const [dx, dz, rotY] of [[-1, -1, SOUTH], [1, 1, NORTH], [-1, 1, EAST], [1, -1, WEST]] as const) town.put("traffic_light", ...at(x + dx * (ROAD_HALF + 0.4), z + dz * (ROAD_HALF + 0.4)), rotY);
  }
}

function layTownHallSquare(town: TownPlan, main: Way, at: (x: number, z: number) => Spot): void {
  const { so, wi } = town.lines;
  const kerb = besideWay(main, 1, 0.6);
  const square = layBand(so + 148, so + 186.5, kerb, (z) => Math.max(kerb(z), wi + 4));
  paintBand(town.surfaces, square, LANE_Y, "herringbone", THEME.brick);
  town.put("fountain", ...at(-9, 176), 0, 1.05);
  town.glows.push({ x: wi - 9, z: so + 176, radius: 7, color: 0x9fd8ff, strength: 0.6 });
  for (let k = 0; k < 6; k += 1) {
    const turn = ((k + 0.5) / 6) * Math.PI * 2;
    town.put("bench", ...at(-9 + Math.cos(turn) * 4.6, 176 + Math.sin(turn) * 4.6), Math.atan2(-Math.cos(turn), -Math.sin(turn)));
  }
  for (const [i, [x, z]] of ([[1.4, 158], [1.4, 166], [1.4, 174], [1.4, 182], [-18, 183.5], [-24, 185]] as const).entries()) town.tree(i % 2 ? "plane" : "linden", ...at(x, z), i * 1.7, 0.9);
  for (const [x, z] of [[-2, 162], [-3, 170], [-3, 183], [-14, 184]] as const) town.lamp(...at(x, z));
  town.put("poster_column", ...at(0, 153.5), 0.2);
  town.parkBikes("town-hall", ...at(-1, 185.6), 0);
}

function layBakersCourt(town: TownPlan, court: Quad): void {
  const [x, z] = [(court.x0 + court.x1) / 2, (court.z0 + court.z1) / 2];
  town.surfaces.rect(court, LANE_Y, "herringbone", THEME.brick);
  town.put("bandstand", x, z, 0, 0.8);
  for (const [i, [dx, dz]] of ([[-11, -5], [-11, 5], [11, -5], [11, 5]] as const).entries()) town.tree(i % 2 ? "cherry" : "robinia", x + dx, z + dz, i * 2, 0.9);
  for (const dx of [-7.5, 7.5]) {
    town.put("cafe_set", x + dx, z - 5, dx);
    town.put("cafe_set", x + dx, z + 5, dx + 1);
    town.put("bench", x + dx, z, dx > 0 ? WEST : EAST);
    town.lamp(x + dx, z - 7.6);
  }
}

function layBeerGarden(town: TownPlan, garden: Quad): void {
  town.surfaces.rect(padded(garden, 1), LANE_Y, "lawn", THEME.lawn);
  town.surfaces.rect(garden, LANE_Y + 0.008, "gravel", THEME.gravel);
  for (let row = 0; row < 3; row += 1) {
    for (let k = 0; k < 4; k += 1) town.put("picnic_table", garden.x0 + 3.6 + row * 5.4, garden.z0 + 4 + k * 6.6, EAST);
  }
  for (const [i, dz] of [1.4, 9.8, 18.4, 27].entries()) {
    town.tree("linden", garden.x0 + 1, garden.z0 + dz, i * 1.9, 0.95);
    town.lamp(garden.x1 - 1, garden.z0 + dz);
  }
  town.put("food_truck", garden.x0 + 6, garden.z1 - 1.6, NORTH);
}

function layPlayPark(town: TownPlan, street: Edge, green: Quad): void {
  const edge = layBand(green.z0, green.z1, street, () => green.x1);
  paintBand(town.surfaces, edge, LANE_Y, "lawn", THEME.lawn);
  edge.slice(1).forEach(([z, x], i) => town.fence([edge[i]![1] + 0.3, edge[i]![0]], [x + 0.3, z]));
  town.put("swing_set", green.x0 + 8, green.z0 + 8, 0.2);
  town.put("slide", green.x0 + 7, green.z0 + 18, 1.1);
  town.put("hoop", green.x0 + 9, green.z1 - 6, NORTH);
  town.put("picnic_blanket", green.x1 - 5, green.z0 + 24, 0.4);
  for (let i = 0; i < 7; i += 1) town.put(TREES[i % TREES.length]!, green.x0 + (i % 2 ? 15.6 : 2.4), green.z0 + 4 + i * 6.8, i * 1.3, 0.85 + (i % 3) * 0.08);
  for (const dz of [12, 28, 42]) {
    town.put("bench", green.x1 - 1.2, green.z0 + dz, WEST);
    town.lamp(green.x1 - 0.6, green.z0 + dz + 2);
  }
}

function park(town: TownPlan, lot: Quad): void {
  const { surfaces, rnd } = town;
  surfaces.rect(lot, LANE_Y, "asphalt", THEME.asphalt);
  const bays = Math.floor((lot.x1 - lot.x0 - 1) / BAY.width);
  const start = (lot.x0 + lot.x1 - bays * BAY.width) / 2;
  const line = (x0: number, x1: number, z0: number, z1: number) => surfaces.rect({ x0, x1, z0, z1 }, LANE_Y + 0.008, "flat", 0xf6efdf);
  for (const [edge, inward] of [[lot.z0, 1], [lot.z1, -1]] as const) {
    for (let bay = 0; bay <= bays; bay += 1) {
      const x = start + bay * BAY.width;
      line(x - 0.05, x + 0.05, Math.min(edge, edge + inward * BAY.depth), Math.max(edge, edge + inward * BAY.depth));
      if (bay < bays && rnd() < TAKEN) town.park(town.pick(CARS), x + BAY.width / 2, edge + inward * (BAY.depth / 2 + 0.1), inward > 0 ? SOUTH : NORTH);
    }
  }
  const middle = (lot.z0 + lot.z1) / 2;
  const island = { x0: lot.x0 + ISLAND.fromEnds, x1: lot.x1 - ISLAND.fromEnds, z0: middle - ISLAND.half, z1: middle + ISLAND.half };
  surfaces.rect(island, LANE_Y + 0.012, "lawn", THEME.lawn);
  for (const x of [island.x0 + 0.5, island.x1 - 0.5]) town.lamp(x, middle);
  const trees = Math.floor((island.x1 - island.x0) / ISLAND.fromEnds) + 1;
  for (let i = 0; i < trees; i += 1) town.put("linden", island.x0 + ((island.x1 - island.x0) * (i + 0.5)) / trees, middle, i * 2.3, 0.8);
}

function fenceSite(town: TownPlan, { x0, x1, z0, z1 }: Quad): void {
  const line = (panel: "site_frame" | "site_hoarding", [fromX, fromZ]: Spot, [toX, toZ]: Spot) => {
    const length = Math.hypot(toX - fromX, toZ - fromZ);
    const panels = Math.round(length / PANEL);
    for (let i = 0; i < panels; i += 1) {
      const share = (i + 0.5) / panels;
      town.put(panel, fromX + (toX - fromX) * share, fromZ + (toZ - fromZ) * share, Math.atan2(fromZ - toZ, toX - fromX), [length / panels / PANEL, 1, 1]);
    }
  };
  town.surfaces.rect(padded({ x0, x1, z0, z1 }, -0.6), LANE_Y, "soil", THEME.soil);
  line("site_hoarding", [x1 - 0.4, z1 - 0.3], [x1 - 0.4, z0 + 0.3]);
  line("site_hoarding", [x0, z1 - 0.3], [x1 - 0.4, z1 - 0.3]);
  line("site_frame", [x0, z0 + 0.3], [x0, z1 - 0.3]);
  town.put("crane", x0 + 9, (z0 + z1) / 2, 0.6, 1.1);
  town.put("scaffold", x1 - FENCE, z0 + 5, EAST);
  town.put("site_supplies", x1 - 8, z1 - FENCE, 0.4);
  town.put("site_supplies", x0 + 4, z0 + FENCE, 1.9);
  for (const dz of [-3, 3]) town.put("barrier", x1 + 0.9, (z0 + z1) / 2 + dz, EAST);
}
