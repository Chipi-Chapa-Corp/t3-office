import { designPlot, type Trade } from "../houseRow.ts";
import { LANE_Y, WALK_WIDTH } from "../levels.ts";
import type { Footing, HouseStyle, Quad } from "../plan.ts";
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
}

const PLOTS: readonly QuarterPlot[] = [
  { name: "Shoes", x: -10.1, z: 52, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "terrace", trade: null },
  { name: "Coffee roaster", x: -10.1, z: 60.42, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "canal", trade: "CAFÉ" },
  { name: "Spices", x: -10.1, z: 68.84, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "painted", trade: "DELI" },
  { name: "Boutique", x: -10.1, z: 77.26, rotY: EAST, w: 8.4, d: 14, floors: 3, style: "deco", trade: null },
  { name: "Market hall", x: -10.1, z: 113, rotY: EAST, w: 24, d: 34, floors: 3, style: "loft", trade: null },
  { name: "Bistro", x: -10.14, z: 129.6, rotY: 1.56, w: 8.4, d: 12, floors: 3, style: "terrace", trade: "PIZZA" },
  { name: "Hairdresser", x: -11.51, z: 140.67, rotY: 1.32, w: 8.4, d: 12, floors: 3, style: "painted", trade: "BARBER" },
  { name: "Optician", x: -16.37, z: 151.76, rotY: 1, w: 8.4, d: 12, floors: 3, style: "deco", trade: null },
  { name: "Chocolate", x: -26.94, z: 163.82, rotY: 0.79, w: 11, d: 14, floors: 4, style: "boulevard", trade: "BAKERY" },
  { name: "Sushi bar", x: -34.63, z: 171.71, rotY: 0.81, w: 11, d: 14, floors: 3, style: "canal", trade: "RAMEN" },
  { name: "Restaurant", x: -41.86, z: 181.22, rotY: 1.01, w: 13, d: 13, floors: 4, style: "boulevard", trade: "PIZZA" },
  { name: "Supermarket", x: 7.5, z: 63, rotY: WEST, w: 30, d: 22, floors: 2, style: "loft", trade: null },
  { name: "Shopping centre", x: 10.5, z: 130, rotY: WEST, w: 40, d: 30, floors: 3, style: "boulevard", trade: null },
  { name: "Department store", x: 4.5, z: 165, rotY: WEST, w: 24, d: 26, floors: 4, style: "deco", trade: null },
  { name: "Town hall", x: -6, z: 188, rotY: NORTH, w: 30, d: 19.5, floors: 4, style: "boulevard", trade: null },
  { name: "Library", x: 17.4, z: 188, rotY: NORTH, w: 16, d: 16, floors: 3, style: "terrace", trade: "BOOKS" },
  { name: "Post office", x: 32.8, z: 207.5, rotY: SOUTH, w: 14, d: 14, floors: 3, style: "terrace", trade: null },
  { name: "Mile flats 1", x: -68, z: 48, rotY: NORTH, w: 24, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Mile flats 6", x: -94.1, z: 48, rotY: NORTH, w: 27.8, d: 12, floors: 4, style: "loft", trade: null },
  { name: "Mile flats 4", x: 43, z: 164, rotY: EAST, w: 22, d: 12, floors: 5, style: "boulevard", trade: null },
  { name: "Mile flats 5", x: 43, z: 184.2, rotY: EAST, w: 18, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Watchmaker", x: -51.3, z: 48, rotY: NORTH, w: 9, d: 12, floors: 3, style: "canal", trade: "ANTIQUES" },
  { name: "Pharmacy", x: -41.6, z: 48, rotY: NORTH, w: 10, d: 12, floors: 3, style: "painted", trade: "PHARMACY" },
  { name: "Pet shop", x: -31.4, z: 48, rotY: NORTH, w: 10, d: 12, floors: 3, style: "timber", trade: "TOYS" },
  { name: "Mile flats 2", x: -48, z: 113, rotY: EAST, w: 24, d: 12, floors: 4, style: "terrace", trade: null },
  { name: "Record shop", x: -45, z: 97.5, rotY: SOUTH, w: 10, d: 12, floors: 3, style: "loft", trade: "RECORDS" },
  { name: "Laundry", x: -76.7, z: 101, rotY: NORTH, w: 10.6, d: 12, floors: 3, style: "painted", trade: null },
  { name: "Vet", x: -65.7, z: 101, rotY: NORTH, w: 11, d: 12, floors: 3, style: "terrace", trade: null },
  { name: "Travel agency", x: -91.79, z: 207.5, rotY: SOUTH, w: 10, d: 13, floors: 3, style: "canal", trade: null },
  { name: "Second hand", x: -81.78, z: 207.5, rotY: SOUTH, w: 10, d: 13, floors: 3, style: "timber", trade: "ANTIQUES" },
  { name: "Mile flats 3", x: -66.78, z: 207.5, rotY: SOUTH, w: 20, d: 12, floors: 4, style: "boulevard", trade: null },
  { name: "Mile flats 7", x: -75, z: 171, rotY: NORTH, w: 26, d: 12, floors: 4, style: "loft", trade: null },
];

const WIDEST_GABLE = 12;
const BLOCK = { north: 47.55, south: 210.45, east: 44.45, corner: 5.65 } as const;
const BAY = { width: 2.7, depth: 5 } as const;
const TAKEN = 0.62;
const BUILDING_SITE = { x0: -37.1, x1: -10.1, z0: 81.6, z1: 97.4 } as const;
const FENCE = 3;
const PANEL = 3.25;
const SKYLINE = {
  south: 222.5,
  fronts: [[52, -36.5], [-49, -106.5], [-119, -160]],
  bend: [[[-129, 206], [-126, 180]], [[-125, 176], [-103, 128]], [[-103, 116], [-128, 64]], [[-130, 60], [-130, 26]]],
} as const;
const STREET_LAMPS = 9;
const STREET_TREES = 13;

export function layTheMile(town: TownPlan, [main, ring]: readonly Way[]): void {
  const { wi, so } = town.lines;
  const at = (x: number, z: number): Spot => [wi + x, so + z];
  const area = (x0: number, x1: number, z0: number, z1: number): Quad => ({ x0: wi + x0, x1: wi + x1, z0: so + z0, z1: so + z1 });
  const [north, south] = [so + BLOCK.north, so + BLOCK.south];
  const east: Edge = (z) => {
    const intoCorner = Math.max(0, north + BLOCK.corner - z, z - south + BLOCK.corner);
    return wi + BLOCK.east - BLOCK.corner + Math.sqrt(Math.max(0, BLOCK.corner ** 2 - intoCorner ** 2));
  };
  town.band(layBand(north, south, besideWay(ring!, 1), besideWay(main!, -1)));
  town.band(layBand(north, south, besideWay(main!, 1), east));

  for (const { trade, style, floors, w, d, x, z, rotY } of PLOTS) {
    const design = designPlot(trade ? `${style}:${trade}` : style, town.rnd);
    town.build({ ...design, x: wi + x, z: so + z, rotY, w, d, floors, roof: w > WIDEST_GABLE ? "flat" : design.roof });
  }

  lineMainStreet(town, main!);
  lineLane(town, at);
  layTownHallSquare(town, main!, at);
  layBakersCourt(town, area(-56, -26, 63, 80));
  layBeerGarden(town, area(-58, -40, 127, 156));
  layPlayPark(town, area(-80, -62, 117, 166));
  park(town, area(10.5, 43, 80, 108));
  park(town, area(-80.6, -58, 64, 96));
  town.surfaces.rect(area(-100, -80.6, 77, 83), LANE_Y, "asphalt", THEME.asphalt);
  fenceSite(town, area(BUILDING_SITE.x0, BUILDING_SITE.x1, BUILDING_SITE.z0, BUILDING_SITE.z1));

  town.lane([at(-9.5, 99.05), at(-86, 99.05)], 2.4);
  for (const x of [-22, -36, -51, -66, -81]) town.lamp(...at(x, 97.9));
  town.overhead("string_lights", at(-44.1, 101), at(-44.1, 97.5));
  layEdges(town, at);
}

function layEdges(town: TownPlan, at: (x: number, z: number) => Spot): void {
  for (const [storey, behind] of [0, 16, 32].entries()) {
    const south = SKYLINE.south + behind;
    for (const [east, west] of SKYLINE.fronts) town.skyline(at(east, south), at(west, south), storey);
    for (const [from, to] of SKYLINE.bend) town.skyline(at(from[0] - behind, from[1]), at(to[0] - behind, to[1]), storey);
  }
}

function lineMainStreet(town: TownPlan, { centre }: Way): void {
  const { wi, so } = town.lines;
  const [from, to] = [nearestOn(centre, wi - ROAD_HALF, so + 52), nearestOn(centre, wi - 42.8, so + 206)];
  for (const side of [-1, 1]) {
    const facing = side * EAST;
    const stand = (along: number, fromKerb: number) => ({ ...spotOnLane(centre, along, side * (ROAD_HALF + fromKerb)), rotY: pointOn(centre, along).yaw + facing });
    for (let along = from + (side > 0 ? 0 : STREET_LAMPS / 2); along < to; along += STREET_LAMPS) {
      const { x, z, rotY } = stand(along, 0.4);
      town.lamp(x, z, rotY);
    }
    for (let i = 0, along = from + 5; along < to; i += 1, along += STREET_TREES) {
      const { x, z, rotY } = stand(along, WALK_WIDTH + 0.9);
      if (town.buildings.some((house) => Math.hypot(house.x - x, house.z - z) < 2)) continue;
      town.tree(i % 3 === 2 ? "robinia" : "linden", x, z, i * 2.1, 0.8);
      const beside = stand(along + STREET_TREES / 2, WALK_WIDTH + 0.7);
      town.put(i % 2 ? "bench" : "planter", beside.x, beside.z, rotY);
    }
  }
}

function lineLane(town: TownPlan, at: (x: number, z: number) => Spot): void {
  for (let x = -104; x < 40; x += 10) if (Math.abs(x + ROAD_HALF) > 7) town.lamp(...at(x, 46.4));
  for (let z = 58; z < 206; z += 10) town.lamp(...at(45.6, z), EAST);
  for (let x = -100; x < 40; x += 10) if (Math.abs(x + 42.8) > 7) town.lamp(...at(x, 211.6), NORTH);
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
  town.surfaces.rect(garden, LANE_Y, "gravel", THEME.gravel);
  for (let row = 0; row < 3; row += 1) {
    for (let k = 0; k < 4; k += 1) town.put("picnic_table", garden.x0 + 3.6 + row * 5.4, garden.z0 + 4 + k * 6.6, EAST);
  }
  for (const [i, dz] of [1.4, 9.8, 18.4, 27].entries()) {
    town.tree("linden", garden.x0 + 1, garden.z0 + dz, i * 1.9, 0.95);
    town.lamp(garden.x1 - 1, garden.z0 + dz);
  }
  town.put("food_truck", garden.x0 + 6, garden.z1 - 1.6, NORTH);
}

function layPlayPark(town: TownPlan, green: Quad): void {
  town.surfaces.rect(green, LANE_Y, "lawn", THEME.lawn);
  town.fence([green.x0, green.z0], [green.x0, green.z1]);
  town.put("swing_set", green.x0 + 8, green.z0 + 8, 0.2);
  town.put("slide", green.x0 + 7, green.z0 + 18, 1.1);
  town.put("hoop", green.x0 + 9, green.z1 - 6, NORTH);
  town.put("picnic_blanket", green.x1 - 5, green.z0 + 24, 0.4);
  for (let i = 0; i < 7; i += 1) town.put(["oak_a", "birch", "cherry", "maple"][i % 4]!, green.x0 + (i % 2 ? 15.6 : 2.4), green.z0 + 4 + i * 6.8, i * 1.3, 0.85 + (i % 3) * 0.08);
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
  for (const x of [lot.x0 + 0.6, (lot.x0 + lot.x1) / 2, lot.x1 - 0.6]) town.lamp(x, middle - 5);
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
  line("site_hoarding", [x1 - 0.4, z1 - 0.3], [x1 - 0.4, z0 + 0.3]);
  line("site_hoarding", [x0, z1 - 0.3], [x1 - 0.4, z1 - 0.3]);
  line("site_frame", [x0, z0 + 0.3], [x0, z1 - 0.3]);
  town.put("crane", x0 + 9, (z0 + z1) / 2, 0.6, 1.1);
  town.put("scaffold", x1 - FENCE, z0 + 5, EAST);
  town.put("site_supplies", x1 - 8, z1 - FENCE, 0.4);
  town.put("site_supplies", x0 + 4, z0 + FENCE, 1.9);
  for (const dz of [-3, 3]) town.put("barrier", x1 + 0.9, (z0 + z1) / 2 + dz, EAST);
}
