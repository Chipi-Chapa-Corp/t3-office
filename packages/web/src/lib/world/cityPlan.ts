import { getPickupBayHalfLength, layoutPickupSlots, PICKUP_BAY, type PickupRoad } from "../vehicleRide.ts";
import { seeded } from "./random.ts";
import { clearShops } from "./shopPlan.ts";
import { boundsOf, type Building, type BuildingKind, type Glow, type GroundPainter, type HouseStyle, inQuad, type Placement, type Quad, toWorldSpot } from "./plan.ts";
import { THEME } from "./theme.ts";

export const GROUND_Y = -0.36;
const ROAD_GAP = 9.4;
const ROAD_WIDTH = 5.6;
const WALK_WIDTH = 1.55;
const STREET_REACH = 128;
const CITY_EAST = 30;
const LANE_INSET = 1.4;
const FENCE_PANEL = 3;
const BOLLARD_STEP = 0.9;
const KERB_MITRE = 0.64;
const GAP_WIDTH = 3.2;
export const ROAD_Y = GROUND_Y + 0.045;
export const WALK_Y = GROUND_Y + 0.085;
export const BLOCK_Y = GROUND_Y + 0.06;
export const BUILDING_LIFT = 0.05;

export const SIGNS = ["CINEMA", "BAKERY", "BOOKS", "RAMEN", "CAFÉ", "RECORDS", "FLOWERS", "PIZZA", "HOTEL", "DELI", "BARBER", "TEA HOUSE", "TOYS", "PHARMACY", "GELATO", "GUITARS", "BICYCLES", "ARCADE", "ANTIQUES"] as const;
const BRICKS = [0xa8674f, 0xb98767, 0x8d5f52, 0xc39a7a, 0x9c7a68] as const;
const STONES = [0xcfc5b3, 0xbfb6a6] as const;
const GLASSES = [0x8d9aa8, 0xa8adb0, 0x7c8b98] as const;
type Shell = Pick<Building, "wall" | "roof"> & { readonly colors: readonly number[]; readonly width: readonly [number, number]; readonly floors: readonly [number, number] };
const HOUSES: Readonly<Record<HouseStyle, readonly Shell[]>> = {
  terrace: [
    { wall: "brick", roof: "gable", colors: BRICKS, width: [5, 6.4], floors: [2, 3] },
    { wall: "stucco", roof: "flat", colors: [0xe3d3b4, 0xc9d3c6, 0xdfb9a2], width: [5.6, 7.4], floors: [3, 4] },
    { wall: "brick", roof: "mansard", colors: BRICKS, width: [5.6, 7.4], floors: [3, 4] },
  ],
  boulevard: [{ wall: "stone", roof: "mansard", colors: [0xd8d0c4, 0xcbc3b6, 0xddd5c9], width: [7, 8.7], floors: [4, 5] }],
  canal: [
    { wall: "brick", roof: "step", colors: [0x8c4a3a, 0x6f4036, 0x9a5b42], width: [4.8, 5.8], floors: [3, 4] },
    { wall: "brick", roof: "bell", colors: [0x7a4438, 0x4f4a48, 0xa06848], width: [4.8, 5.6], floors: [3, 4] },
  ],
  painted: [{ wall: "clapboard", roof: "gable", colors: [0x8fb0ba, 0xd9a7a0, 0xa9b98d, 0xe0c27a, 0x9d93b8], width: [5.4, 6.6], floors: [3, 4] }],
  deco: [{ wall: "stucco", roof: "crown", colors: [0xe9c9b4, 0xbfd6cc, 0xefe0bf, 0xc9d4e0], width: [6.6, 8.4], floors: [3, 4] }],
  loft: [{ wall: "brick", roof: "flat", colors: [0x8d5545, 0x74493f, 0xa3694f], width: [7.2, 8.7], floors: [3, 5] }],
  timber: [{ wall: "stucco", roof: "gable", colors: [0xeadfc6, 0xe3cfa6, 0xd9b48f], width: [5, 6.4], floors: [2, 3] }],
};
const PARADE: readonly HouseStyle[] = ["terrace", "painted", "boulevard", "canal", "loft", "timber", "terrace", "deco", "canal", "painted", "loft", "boulevard", "timber"];
const CARS = [0xe9605a, 0x6fb3dc, 0xfff6e6, 0x58a89b, 0xf4b24a, 0x4d6aa3, 0xf5a3b4];
const LAMP_GLOW = 0xffb765;

export interface CityFrame {
  readonly centerX: number;
  readonly centerZ: number;
  readonly halfW: number;
  readonly halfD: number;
  readonly skatepark: Quad;
  readonly walkable: Quad;
  readonly hallZ: number;
}

export interface Lane {
  readonly axis: "x" | "z";
  readonly fixed: number;
  readonly direction: 1 | -1;
  readonly from: number;
  readonly to: number;
  readonly stops: readonly number[];
}

export interface RoadGate {
  readonly axis: Lane["axis"];
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly bollards: readonly Placement[];
}

export interface CityPlan {
  readonly garden: Quad;
  readonly blocks: readonly Quad[];
  readonly paved: readonly Quad[];
  readonly raised: readonly Quad[];
  readonly roads: readonly Quad[];
  readonly placements: readonly Placement[];
  readonly buildings: readonly Building[];
  readonly glows: readonly Glow[];
  readonly lanes: readonly Lane[];
  readonly gates: readonly RoadGate[];
  readonly pickupRoad: PickupRoad;
  readonly walkable: Quad;
  surfaceAt(x: number, z: number): number;
}

interface Heading {
  readonly x: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
  readonly rotY: number;
}

export const VEHICLES = [
  { asset: "tram", length: 12, speed: 6.6 },
  { asset: "car_hatch", length: 3, speed: 9.4 },
  { asset: "car_taxi", length: 3.4, speed: 10.4 },
  { asset: "car_wagon", length: 3.4, speed: 8.8 },
  { asset: "car_van", length: 3.6, speed: 8.2 },
] as const;
export { CARS as CAR_PAINTS };

export function planCity(frame: CityFrame, surfaces: GroundPainter): CityPlan {
  const { centerX, centerZ, halfW, halfD, skatepark, walkable, hallZ } = frame;
  const rnd = seeded(2027);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)]!;
  const wi = centerX - halfW - ROAD_GAP;
  const wo = wi - ROAD_WIDTH;
  const ni = centerZ - halfD - ROAD_GAP;
  const no = ni - ROAD_WIDTH;
  const si = centerZ + halfD + ROAD_GAP;
  const so = si + ROAD_WIDTH;
  const east = centerX + halfW;
  const cityEnd = east + CITY_EAST;
  const westEnd = wo - STREET_REACH;
  const eastEnd = east + STREET_REACH;
  const northEnd = no - STREET_REACH;
  const southEnd = so + STREET_REACH;
  const slotCount = 2;
  const bayHalf = getPickupBayHalfLength(slotCount);
  const kerbX = wi + PICKUP_BAY.depth;
  const pickupRoad: PickupRoad = {
    laneX: wi - LANE_INSET,
    kerbX,
    entryZ: southEnd - 2,
    exitZ: northEnd + 2,
    ringSouthZ: so,
    ringNorthZ: no,
    slotZ: layoutPickupSlots(hallZ, slotCount),
  };
  const placements: Placement[] = [];
  const glows: Glow[] = [];
  const buildings: Building[] = [];
  const put = (asset: string, x: number, z: number, rotY = 0, scale: Placement["scale"] = 1, extra: Partial<Placement> = {}) =>
    placements.push({ asset, x, y: surfaceAt(x, z), z, rotY, scale, ...extra });

  const heightAt = (x: number, z: number): number => {
    const away = Math.max(0, x - (cityEnd + 6)) * Math.min(1, Math.max(0, Math.max(no - 8 - z, z - so - 8, x - eastEnd + 70)) / 26);
    const swell = Math.min(1, away / 40);
    return GROUND_Y + swell * (2.1 + 1.6 * Math.sin(x * 0.055 + 1) * Math.cos(z * 0.047) + 0.9 * Math.sin((x + z) * 0.09));
  };

  const roads: Quad[] = [
    { x0: wo, x1: wi, z0: northEnd, z1: southEnd },
    { x0: westEnd, x1: eastEnd, z0: no, z1: ni },
    { x0: westEnd, x1: eastEnd, z0: si, z1: so },
  ];
  const bayStart = hallZ - bayHalf;
  const bayEnd = hallZ + bayHalf;
  const bay: Quad = { x0: wi, x1: kerbX, z0: bayStart, z1: bayEnd };
  const kerbside: readonly Quad[] = [
    { x0: wi, x1: wi + WALK_WIDTH, z0: ni, z1: bayStart },
    { x0: wi, x1: wi + WALK_WIDTH, z0: bayEnd, z1: si },
    { x0: kerbX, x1: kerbX + WALK_WIDTH, z0: bayStart, z1: bayEnd },
  ];
  const raised: Quad[] = [
    { x0: wi, x1: eastEnd, z0: ni, z1: ni + WALK_WIDTH },
    { x0: wi, x1: eastEnd, z0: si - WALK_WIDTH, z1: si },
    { x0: wi, x1: cityEnd, z0: no - WALK_WIDTH, z1: no },
    { x0: wi, x1: cityEnd, z0: so, z1: so + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: no - WALK_WIDTH, z1: no },
    { x0: westEnd, x1: wo, z0: so, z1: so + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: ni, z1: ni + WALK_WIDTH },
    { x0: westEnd, x1: wo, z0: si - WALK_WIDTH, z1: si },
    { x0: wo - WALK_WIDTH, x1: wo, z0: ni, z1: si },
    { x0: wo - WALK_WIDTH, x1: wo, z0: northEnd, z1: no },
    { x0: wi, x1: wi + WALK_WIDTH, z0: northEnd, z1: no },
    { x0: wo - WALK_WIDTH, x1: wo, z0: so, z1: southEnd },
    { x0: wi, x1: wi + WALK_WIDTH, z0: so, z1: southEnd },
  ];
  const kerbHeightAt = (x: number, z: number): number | null => {
    if (x < wi || x > kerbX + WALK_WIDTH || z < ni + WALK_WIDTH || z > si - WALK_WIDTH) return null;
    const edgeAt = (pad: number) => wi + Math.max(0, Math.min(PICKUP_BAY.depth, z - bayStart + pad, bayEnd - z + pad));
    if (x < edgeAt(0)) return ROAD_Y;
    return x < edgeAt(KERB_MITRE) + WALK_WIDTH ? WALK_Y : GROUND_Y;
  };
  const squareWest = skatepark.x0 - 1.4;
  const square: Quad = { x0: squareWest, x1: wo - WALK_WIDTH, z0: ni + WALK_WIDTH, z1: skatepark.z0 - 1.2 };
  const play: Quad = { x0: squareWest, x1: wo - WALK_WIDTH, z0: skatepark.z1 + 1.2, z1: si - WALK_WIDTH };
  const blocks: Quad[] = [
    { x0: wi + WALK_WIDTH, x1: cityEnd, z0: no - 34, z1: no - WALK_WIDTH },
    { x0: westEnd, x1: wo - WALK_WIDTH, z0: no - 34, z1: no - WALK_WIDTH },
    { x0: wi + WALK_WIDTH, x1: cityEnd, z0: so + WALK_WIDTH, z1: so + 34 },
    { x0: westEnd, x1: wo - WALK_WIDTH, z0: so + WALK_WIDTH, z1: so + 34 },
    { x0: westEnd, x1: squareWest, z0: ni + WALK_WIDTH, z1: si - WALK_WIDTH },
  ];
  const apron: Quad = { x0: squareWest, x1: wo - WALK_WIDTH, z0: square.z1, z1: play.z0 };
  const paved: Quad[] = [square, apron];
  const surfaceAt = (x: number, z: number): number => {
    const isOn = (quads: readonly Quad[]) => quads.some((q) => inQuad(q, x, z));
    return kerbHeightAt(x, z) ?? (isOn(raised) ? WALK_Y : isOn(roads) ? ROAD_Y : isOn(paved) || isOn(blocks) ? BLOCK_Y : heightAt(x, z));
  };

  surfaces.field({ x0: westEnd, x1: eastEnd + 40, z0: northEnd, z1: southEnd }, 64, heightAt, "lawn", THEME.lawn);
  for (const road of roads) surfaces.rect(road, ROAD_Y, "asphalt", THEME.asphalt);
  const bend = PICKUP_BAY.depth;
  surfaces.strip([[wi, bayStart], [wi, bayStart + bend], [wi, bayEnd - bend], [wi, bayEnd]], [[wi, bayStart], [kerbX, bayStart + bend], [kerbX, bayEnd - bend], [wi, bayEnd]], ROAD_Y, "asphalt", THEME.asphalt);
  surfaces.strip(
    [[wi, ni], [wi, bayStart], [kerbX, bayStart + bend], [kerbX, bayEnd - bend], [wi, bayEnd], [wi, si]],
    [[wi + WALK_WIDTH, ni], [wi + WALK_WIDTH, bayStart - KERB_MITRE], [kerbX + WALK_WIDTH, bayStart + bend - KERB_MITRE], [kerbX + WALK_WIDTH, bayEnd - bend + KERB_MITRE], [wi + WALK_WIDTH, bayEnd + KERB_MITRE], [wi + WALK_WIDTH, si]],
    WALK_Y,
    "pavers",
    THEME.paving,
    0.09,
  );
  for (const walk of raised) surfaces.rect(walk, WALK_Y, "pavers", THEME.paving, 0.09);
  for (const block of blocks) surfaces.rect(block, BLOCK_Y, "pavers", THEME.stone);
  surfaces.rect(apron, BLOCK_Y, "pavers", THEME.stone);
  surfaces.rect(square, BLOCK_Y, "herringbone", THEME.brick);

  const dash = (x0: number, x1: number, z0: number, z1: number) => surfaces.rect({ x0, x1, z0, z1 }, ROAD_Y + 0.008, "flat", 0xf6efdf);
  const crossings = [ni, si].map((inner) => (inner === ni ? [no, ni] : [si, so]) as readonly [number, number]);
  const nearCrossing = (z: number) => crossings.some(([a, b]) => z > a - 4.2 && z < b + 4.2);
  for (let z = bayStart + bend; z < bayEnd - bend; z += 1.3) dash(wi - 0.05, wi + 0.05, z, z + 0.7);
  for (const z of pickupRoad.slotZ) {
    for (const end of [z - 2.5, z + 2.5]) dash(wi + 0.35, kerbX - 0.2, end - 0.05, end + 0.05);
  }
  for (let z = northEnd; z < southEnd; z += 3.2) if (!nearCrossing(z)) dash((wo + wi) / 2 - 0.06, (wo + wi) / 2 + 0.06, z, z + 1.5);
  for (const [a, b] of crossings) {
    for (let x = westEnd; x < eastEnd; x += 3.2) if (x < wo - 4.2 || x > wi + 4.2) dash(x, x + 1.5, (a + b) / 2 - 0.06, (a + b) / 2 + 0.06);
    for (let k = 0; k < 8; k += 1) {
      const t = 0.35 + k * 0.66;
      dash(wo + t, wo + t + 0.36, a - 1.75, a - 0.35);
      dash(wo + t, wo + t + 0.36, b + 0.35, b + 1.75);
      dash(wo - 1.75, wo - 0.35, a + t, a + t + 0.36);
      dash(wi + 0.35, wi + 1.75, a + t, a + t + 0.36);
    }
    for (const [x, z, rotY] of [[wo - 0.4, a - 0.4, 0], [wi + 0.4, b + 0.4, Math.PI], [wo - 0.4, b + 0.4, Math.PI / 2], [wi + 0.4, a - 0.4, -Math.PI / 2]] as const) put("traffic_light", x, z, rotY);
  }

  const fence = (x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const panels = Math.ceil(length / FENCE_PANEL);
    const rotY = Math.atan2(z0 - z1, x1 - x0);
    for (let i = 0; i < panels; i += 1) {
      const t = (i + 0.5) / panels;
      put("fence", x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, rotY, [length / panels / FENCE_PANEL, 1, 1]);
    }
  };
  const gates: RoadGate[] = [];
  const barriers: Placement[] = [];
  const closeStreet = (axis: Lane["axis"], at: number, from: number, to: number, road: readonly [number, number]) => {
    const count = Math.ceil((to - from) / BOLLARD_STEP);
    const bollards = Array.from({ length: count + 1 }, (_, i): Placement => {
      const side = from + ((to - from) * i) / count;
      const isOnRoad = side > road[0] && side < road[1];
      return { asset: "bollard", x: axis === "x" ? at : side, y: isOnRoad ? ROAD_Y : WALK_Y, z: axis === "x" ? side : at, rotY: 0, scale: 1, isShadowless: true };
    });
    const isInTraffic = (p: Placement) => p.y === ROAD_Y;
    barriers.push(...bollards.filter((p) => !isInTraffic(p)));
    gates.push({ axis, at, from: road[0], to: road[1], bollards: bollards.filter(isInTraffic) });
  };

  let nextSign = 1;
  let nextHouse = 0;
  const designHouse = (style: HouseStyle): Omit<Building, "x" | "z" | "rotY"> => {
    const { colors, width, floors, ...shell } = pick(HOUSES[style]);
    const isShop = rnd() < 0.76;
    if (isShop) nextSign = nextSign === SIGNS.length - 1 ? 1 : nextSign + 1;
    return {
      ...shell,
      kind: "shop",
      style,
      seed: 1 + Math.floor(rnd() * 99991),
      color: pick(colors),
      w: width[0] + rnd() * (width[1] - width[0]),
      d: 6.6,
      floors: floors[0] + Math.round(rnd() * (floors[1] - floors[0])),
      sign: isShop ? nextSign : -1,
    };
  };
  const design = (kind: BuildingKind): Omit<Building, "x" | "z" | "rotY"> => {
    if (kind === "shop") return designHouse(PARADE[nextHouse++ % PARADE.length]!);
    const roll = rnd();
    const wall = roll < 0.5 ? "curtain" : roll < 0.75 ? "stone" : "brick";
    const color = pick({ brick: BRICKS, stone: STONES, curtain: GLASSES }[wall]);
    const plain = { kind, style: "deco", seed: 1 + Math.floor(rnd() * 99991), wall, color, roof: "flat", sign: -1 } as const;
    if (kind === "civic") return { ...plain, w: 12, d: 8, floors: 3, wall: "stone", color: STONES[0] };
    if (kind === "cinema") return { ...plain, w: 9.6, d: 8, floors: 3, wall: "stucco", color: 0xd8cbb3, sign: 0 };
    if (kind === "tower") return { ...plain, w: 8 + rnd() * 2, d: 8 + rnd(), floors: 8 + Math.floor(rnd() * 7) };
    return { ...plain, w: 8 + rnd() * 5, d: 8, floors: 7 + Math.floor(rnd() * 13) };
  };
  const row = (start: Heading, kinds: readonly (BuildingKind | "gap")[], limit: number, isStreetfront = false) => {
    let along = 0;
    const closeFront = (from: number, to: number) => {
      const back = (t: number) => [start.x + start.dx * t - Math.sin(start.rotY) * 0.3, start.z + start.dz * t - Math.cos(start.rotY) * 0.3] as const;
      if (isStreetfront) fence(...back(from), ...back(to));
    };
    for (let i = 0; along < limit; i += 1) {
      const kind = kinds[i % kinds.length]!;
      if (kind === "gap") {
        const at = along + 1.6;
        put(pick(["oak_a", "poplar", "birch", "cherry"]), start.x + start.dx * at - Math.sin(start.rotY) * 1.8, start.z + start.dz * at - Math.cos(start.rotY) * 1.8, rnd() * 6, 0.86);
        closeFront(along, along + GAP_WIDTH);
        along += GAP_WIDTH;
        continue;
      }
      const shape = design(kind);
      if (along + shape.w > limit) {
        closeFront(along, limit);
        break;
      }
      const at = along + shape.w / 2;
      const x = start.x + start.dx * at;
      const z = start.z + start.dz * at;
      buildings.push({ ...shape, x, z, rotY: start.rotY });
      if (shape.sign >= 0 || kind === "civic") {
        const reach = shape.w * 0.95;
        const footing = { x, z, rotY: start.rotY };
        glows.push({ ...toWorldSpot(footing, 0, 1.1), radius: reach, color: 0xffa95c, strength: 0.8, clip: boundsOf(footing, [-reach, reach], [0, reach + 1.1]) });
      }
      along += shape.w + (kind === "far" ? 1 + rnd() * 5 : kind === "tower" ? 3 + rnd() * 4 : 0.06);
    }
  };

  const front = { n: no - WALK_WIDTH - 0.35, s: so + WALK_WIDTH + 0.35 };
  const eastSpan = cityEnd - wi - WALK_WIDTH - 0.4;
  const westSpan = 58;
  const cornerW = wo - WALK_WIDTH - 0.4;
  const cornerE = wi + WALK_WIDTH + 0.4;
  const street = ["shop", "shop", "shop", "gap"] as const;
  row({ x: cornerE, z: front.n, dx: 1, dz: 0, rotY: 0 }, ["shop", "shop", "gap", "cinema", "shop", "shop", "shop", "gap", "shop", "shop", "shop", "gap"], eastSpan, true);
  row({ x: cornerW, z: front.n, dx: -1, dz: 0, rotY: 0 }, street, westSpan, true);
  row({ x: cornerE, z: front.s, dx: 1, dz: 0, rotY: Math.PI }, street, eastSpan, true);
  row({ x: cornerW, z: front.s, dx: -1, dz: 0, rotY: Math.PI }, street, westSpan, true);
  const westFront = squareWest - 0.5;
  const westRow = { from: square.z0 + 1.2, to: si - WALK_WIDTH - 0.4 };
  row({ x: westFront, z: westRow.from, dx: 0, dz: 1, rotY: Math.PI / 2 }, ["civic", "gap", "shop", "shop", "shop", "gap", "shop", "shop", "shop"], westRow.to - westRow.from, true);

  const eastEdge = walkable.x1 - 0.5;
  fence(eastEdge, ni + WALK_WIDTH, eastEdge, si - WALK_WIDTH);
  closeStreet("z", front.n, cornerW, cornerE, [wo, wi]);
  closeStreet("z", front.s, cornerW, cornerE, [wo, wi]);
  closeStreet("x", eastEdge, front.n, ni + WALK_WIDTH, [no, ni]);
  closeStreet("x", eastEdge, si - WALK_WIDTH, front.s, [si, so]);
  closeStreet("x", westFront - 0.3, front.n, westRow.from, [no, ni]);
  closeStreet("x", westFront - 0.3, westRow.to, front.s, [si, so]);

  row({ x: cornerE + 1, z: front.n - 12, dx: 1, dz: 0, rotY: 0 }, ["tower"], eastSpan - 8);
  row({ x: cornerW - 1, z: front.n - 12, dx: -1, dz: 0, rotY: 0 }, ["tower"], westSpan);
  row({ x: squareWest - 13, z: square.z0 - 2, dx: 0, dz: 1, rotY: Math.PI / 2 }, ["tower"], si - square.z0);
  row({ x: cornerE + 2, z: front.s + 11, dx: 1, dz: 0, rotY: Math.PI }, ["tower"], eastSpan - 12);
  row({ x: cornerW - 2, z: front.s + 11, dx: -1, dz: 0, rotY: Math.PI }, ["tower"], westSpan - 6);
  for (const [i, depth] of [26, 40].entries()) {
    row({ x: cornerE + i * 5, z: front.n - depth, dx: 1, dz: 0, rotY: 0 }, ["far"], eastSpan + 4 - i * 20);
    row({ x: cornerW - i * 3, z: front.n - depth, dx: -1, dz: 0, rotY: 0 }, ["far"], westSpan + 24);
    row({ x: squareWest - depth, z: no, dx: 0, dz: 1, rotY: Math.PI / 2 }, ["far"], so - no);
    row({ x: cornerE + i * 5, z: front.s + depth, dx: 1, dz: 0, rotY: Math.PI }, ["far"], eastSpan - 12 - i * 12);
    row({ x: cornerW - i * 3, z: front.s + depth, dx: -1, dz: 0, rotY: Math.PI }, ["far"], westSpan + 16);
  }

  const lampAt = (x: number, z: number, rotY = 0) => {
    put("lamp", x, z, rotY, 1, { y: WALK_Y });
    glows.push({ x, z, radius: 6.4, color: LAMP_GLOW, strength: 1 });
  };
  const verge = (x: number, z: number, i: number, inward: readonly [number, number]) => {
    if (i % 2 === 0) lampAt(x - inward[0] * 0.55, z - inward[1] * 0.55, inward[0] !== 0 ? Math.PI / 2 : 0);
    else put(["oak_a", "maple", "oak_b", "cherry", "birch_gold", "oak_a", "pine_b"][(i >> 1) % 7]!, x + inward[0] * 1.35, z + inward[1] * 1.35, i * 1.9, 0.82 + rnd() * 0.24);
  };
  for (let i = 0, x = wi + 5; x < cityEnd + 24; i += 1, x += 4.4) {
    verge(x, ni + WALK_WIDTH / 2, i, [0, 1]);
    verge(x + 2, si - WALK_WIDTH / 2, i + 1, [0, -1]);
    if (i % 2 === 0 && x < cityEnd - 2) {
      lampAt(x + 2.2, no - 0.35);
      lampAt(x + 2.2, so + 0.35);
    }
    if (i % 5 === 2 && x < cityEnd - 2) {
      put("bench", x, no - WALK_WIDTH + 0.45, 0, 1, { y: WALK_Y });
      put(pick(["mailbox", "hydrant"]), x + 1.4, no - 0.4, 0, 1, { y: WALK_Y });
    }
  }
  const busStopZ = square.z1 - 4.5;
  for (let i = 0, z = ni + 4.6; z < si - 4; i += 1, z += 4.4) {
    if (Math.abs(z - hallZ) > bayHalf + 1.8) verge(wi + WALK_WIDTH / 2, z, i, [1, 0]);
    if (i % 2 === 0 && Math.abs(z + 1 - busStopZ) > 3.4) lampAt(wo - 0.35, z + 1, Math.PI / 2);
  }
  put("bus_stop", wo - WALK_WIDTH / 2 - 0.1, busStopZ, Math.PI / 2, 1, { y: WALK_Y });
  put("hydrant", wi + 0.5, si - 3.4, 0, 1, { y: WALK_Y });
  put("mailbox", wi + 1.1, ni + 1.1, 0, 1, { y: WALK_Y });

  const sx = (square.x0 + square.x1) / 2;
  const sz = (square.z0 + square.z1) / 2;
  const onSquare = { y: BLOCK_Y };
  put("fountain", sx - 1.5, sz, 0, 1.05, onSquare);
  glows.push({ x: sx - 1.5, z: sz, radius: 7, color: 0x9fd8ff, strength: 0.6 });
  put("stall_fruit", square.x1 - 3.2, square.z0 + 2.2, 0.1, 1, onSquare);
  put("stall_craft", square.x1 - 6.8, square.z0 + 2.1, -0.08, 1, onSquare);
  put("stall_craft", square.x1 - 2.4, square.z1 - 3, -Math.PI / 2 + 0.1, 1, onSquare);
  put("stall_fruit", square.x1 - 2.4, square.z1 - 6.4, -Math.PI / 2, 1, onSquare);
  put("food_truck", sx + 2.6, square.z1 - 1.8, Math.PI + 0.08, 1, onSquare);
  put("bandstand", square.x0 + 5.6, square.z1 - 3.9, Math.PI * 0.75, 0.92, onSquare);
  glows.push({ x: square.x0 + 5.6, z: square.z1 - 3.9, radius: 5.5, color: LAMP_GLOW, strength: 1 }, { x: sx + 2.6, z: square.z1 - 3, radius: 5, color: 0xffb765, strength: 1 });
  for (let k = 0; k < 8; k += 1) {
    const a = (k / 8) * Math.PI * 2 + 0.39;
    if (k % 2 === 0) put("bench", sx - 1.5 + Math.cos(a) * 4.3, sz + Math.sin(a) * 4.3, Math.atan2(-Math.cos(a), -Math.sin(a)), 1, onSquare);
    else put("topiary", sx - 1.5 + Math.cos(a) * 4.2, sz + Math.sin(a) * 4.2, 0, 1, onSquare);
  }
  for (const [x, z] of [[square.x0 + 1.4, square.z0 + 1.6], [square.x0 + 1.4, sz + 1], [square.x1 - 10.6, square.z0 + 1.5], [square.x1 - 1.4, sz - 1.2]] as const) put("cherry", x, z, x, 0.95, onSquare);

  const park = skatepark;
  const parkX = (park.x0 + park.x1) / 2;
  const onPark = { y: GROUND_Y + 0.06 };
  surfaces.rect({ x0: park.x0 - 0.38, x1: park.x1 + 0.38, z0: park.z0 - 0.12, z1: park.z1 + 0.12 }, GROUND_Y + 0.066, "skate", 0xb7b1a6);
  buildings.push({ ...design("mural"), x: parkX - 1, z: park.z0 - 0.62, rotY: 0, w: park.x1 - park.x0 - 5, d: 0.3, color: 0x8d8a84 });
  for (let z = park.z0 + 1.6; z < park.z1; z += 3) put("chain_fence", park.x0 - 0.9, z, Math.PI / 2, 1, onPark);
  put("bleacher", parkX + 7.4, park.z1 - 0.7, Math.PI, 1, onPark);
  put("bleacher", parkX - 8.6, park.z1 - 0.7, Math.PI, 1, onPark);
  for (const x of [parkX - 3.2, parkX + 2]) {
    put("planter", x, park.z1 + 0.62, 0, 1, onPark);
    for (const dx of [-0.6, 0.6]) put("bush_a", x + dx, park.z1 + 0.62, dx * 3, 0.62, { y: GROUND_Y + 0.46 });
  }
  const entrance = park.z0 + 11.8;
  put("planter", park.x1 - 0.05, entrance, Math.PI / 2, 1, onPark);
  for (const dz of [-0.6, 0.6]) put("bush_a", park.x1 - 0.05, entrance + dz, dz * 5, 0.62, { y: GROUND_Y + 0.46 });
  for (const z of [park.z0 + 2.4, park.z0 + 8, park.z1 - 6, park.z1 - 1.6]) put("poplar", park.x0 - 2.2, z, z, 0.8, onSquare);

  const court: Quad = { x0: play.x1 - 9.4, x1: play.x1 - 1, z0: play.z0 + 1, z1: Math.min(play.z1 - 1, play.z0 + 12) };
  surfaces.rect(court, BLOCK_Y, "court", 0xe08a58);
  put("hoop", (court.x0 + court.x1) / 2, court.z0 + 0.3, 0, 1, onSquare);
  paved.push(court);
  const sand: Quad = { x0: play.x0 + 2, x1: play.x0 + 13, z0: play.z0 + 1.6, z1: Math.min(play.z1 - 2, play.z0 + 10) };
  surfaces.rect(sand, BLOCK_Y - 0.01, "gravel", 0xf0d8a4);
  paved.push(sand);
  put("swing_set", sand.x0 + 3, sand.z0 + 2.6, 0.2, 1, onSquare);
  put("slide", sand.x0 + 7.6, sand.z0 + 3, -0.5, 1, onSquare);
  put("picnic_table", sand.x1 + 1.9, play.z0 + 5, 0.2);
  put("bench", sand.x0 + 4.5, sand.z1 + 0.6, Math.PI);
  put("bench", court.x0 - 1.2, (court.z0 + court.z1) / 2, Math.PI / 2);
  for (const [asset, x, z, s] of [["oak_b", play.x0 + 1, play.z0 + 2, 0.9], ["maple", sand.x1 + 1.6, play.z0 + 1.6, 0.85], ["poplar", play.x0 + 0.8, sand.z1 + 0.4, 0.95], ["birch", sand.x1 + 1.4, sand.z1 + 0.2, 0.9], ["pine_a", play.x0 + 3.4, play.z1 - 0.9, 0.8]] as const) put(asset, x, z, x * 1.3, s);

  const meadow = cityEnd + 8;
  put("windmill", meadow + 20, no - 17, 0.5, 1.15);
  for (const [x, z, rotY] of [[8, no - 7, 0.1], [22, so + 8, Math.PI - 0.2], [36, no - 8, -0.15], [6, so + 9, Math.PI + 0.1]] as const) {
    buildings.push({ ...designHouse(z < centerZ ? "painted" : "timber"), x: meadow + x, z, rotY, w: 5.6, d: 5.6, floors: 2, sign: -1 });
    for (let k = -1; k <= 1; k += 1) put("fence", meadow + x + k * 3, z + (z < centerZ ? 3.4 : -3.4), 0);
    put("oak_a", meadow + x + 4.6, z - 1.4, x, 0.95);
  }
  for (let k = 0; k < 7; k += 1) put("hay", meadow + 10 + rnd() * 34, (k % 2 ? no - 13 : so + 14) + rnd() * 6 - 3, rnd() * 6, 1);
  for (let k = 0; k < 74; k += 1) {
    const isNorth = k % 2 === 0;
    const x = meadow + 2 + rnd() * 88;
    const z = (isNorth ? no - 21 : so + 20) + (isNorth ? -1 : 1) * rnd() * 46;
    put(pick(["pine_a", "pine_a", "pine_b", "oak_b", "maple", "birch_gold", "poplar"]), x, z, rnd() * 6, 0.9 + rnd() * 0.5, { isShadowless: true });
  }
  for (let k = 0; k < 18; k += 1) put(pick(["pine_a", "oak_a", "pine_b"]), eastEnd - 34 + rnd() * 40, centerZ + (rnd() - 0.5) * (si - ni + 20), rnd() * 6, 1 + rnd() * 0.4, { isShadowless: true });
  put("balloon", meadow - 12, no - 24, 0.4, 1.5, { y: 15, isShadowless: true });
  put("balloon", meadow + 30, no - 4, 1.2, 1.1, { y: 19, isShadowless: true });
  put("balloon", wo - 34, no - 9, 0.9, 1.2, { y: 24, isShadowless: true });

  const avenueStops = { down: [no - 2.4, si - 2.4], up: [so + 2.4, ni + 2.4] };
  const lanes: Lane[] = [
    { axis: "z", fixed: wo + LANE_INSET, direction: 1, from: northEnd, to: southEnd, stops: avenueStops.down },
    { axis: "z", fixed: wi - LANE_INSET, direction: -1, from: southEnd, to: northEnd, stops: avenueStops.up },
    ...crossings.flatMap(([a, b]): Lane[] => [
      { axis: "x", fixed: b - LANE_INSET, direction: 1, from: westEnd, to: eastEnd, stops: [wo - 2.4] },
      { axis: "x", fixed: a + LANE_INSET, direction: -1, from: eastEnd, to: westEnd, stops: [wi + 2.4] },
    ]),
  ];

  return {
    garden: { x0: wi + WALK_WIDTH, x1: east + ROAD_GAP - WALK_WIDTH, z0: ni + WALK_WIDTH, z1: si - WALK_WIDTH },
    blocks,
    paved,
    raised: [...raised, ...kerbside],
    roads: [...roads, bay],
    placements: [...clearShops(placements, buildings), ...barriers],
    buildings,
    glows,
    lanes,
    gates,
    pickupRoad,
    walkable,
    surfaceAt,
  };
}
