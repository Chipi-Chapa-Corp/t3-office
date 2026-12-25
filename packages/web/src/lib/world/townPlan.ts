import type { QuarterName } from "@t3-office/protocol";
import { CABINET, type Cellar, digCellar, HATCH, WELL_WIDTH } from "./cellar/cellarPlan.ts";
import type { ThingHome } from "../things/thing.ts";
import { BIKE_RACK } from "./bikeRack.ts";
import { pitsOf, planHalls } from "./halls.ts";
import { BOARDS, type Design, designPlot, type Gate, isAddress, OPEN_HOUSES, type Plot } from "./houseRow.ts";
import { type AccentKind, boundsOf, type Building, type Footing, type Glow, type GroundPainter, inQuad, type LandmarkKind, overlaps, type Placement, type Quad, toWorldSpot } from "./plan.ts";
import { type Band, isInBand, paintBand } from "./quarters/bands.ts";
import type { Roads } from "./roads.ts";
import { seeded } from "./random.ts";
import { BLOCK_Y, GROUND_Y, LANE_Y, ROAD_Y } from "./levels.ts";
import { climbAt } from "./lookout.ts";
import { type Entrance, hasShop, isInShopsWay, planShop, type Shop } from "./shopPlan.ts";
import { THEME } from "./theme.ts";
import { ROPE_SPAN } from "./townProps.ts";
import { type CarName, FLEET } from "./vehicles/catalog.ts";

const FENCE_PANEL = 3;
const SHORTEST_FENCE = 0.3;
const HEDGE = 1.5;
const ROOM_FOR_PLANTER = 1.8;
const BOLLARD_STEP = 0.88;
const BOLLARD_INSET = 0.3;
const GAP_WIDTH = 3.2;
const HATCH_LIGHT = { radius: 2.6, strength: 0.8 } as const;
const PARTY_GAP = 0.06;
const BESIDE_THE_CABINET = CABINET.x + CABINET.halfWidth + 0.05;
const STEP_ASIDE = 1.5;
const NARROWEST = 4.6;
export const LAMP = { radius: 3.5, apart: 4.9 } as const;
const STREET_TREES = ["linden", "robinia", "cherry", "birch"] as const;
const NARROW_TREE = "poplar";

export type Spot = readonly [number, number];

export interface Joint {
  readonly x: number;
  readonly z: number;
  readonly rotY: number;
}

export interface TownLines {
  readonly wo: number;
  readonly wi: number;
  readonly no: number;
  readonly ni: number;
  readonly si: number;
  readonly so: number;
  readonly cityEnd: number;
  readonly eastEdge: number;
  readonly westEnd: number;
  readonly eastEnd: number;
  readonly northEnd: number;
  readonly southEnd: number;
  readonly lawnEnd: number;
  readonly squareWest: number;
  readonly northGate: number;
  readonly upperNorth: number;
  readonly upperSouth: number;
  readonly westStreetEast: number;
  readonly westStreetWest: number;
  readonly gardenSouth: number;
  readonly roadEnd: number;
  readonly quarters: readonly QuarterName[];
}

export function around(outer: Quad, hole: Quad): Quad[] {
  return [
    { ...outer, z1: hole.z0 },
    { ...outer, z0: hole.z1 },
    { x0: outer.x0, x1: hole.x0, z0: hole.z0, z1: hole.z1 },
    { x0: hole.x1, x1: outer.x1, z0: hole.z0, z1: hole.z1 },
  ];
}

export function carveOut(quads: readonly Quad[], holes: readonly Quad[]): readonly Quad[] {
  return holes.reduce<readonly Quad[]>((rest, hole) => rest.flatMap((quad) => {
    if (!overlaps(quad, hole)) return [quad];
    const inside = { x0: Math.max(quad.x0, hole.x0), x1: Math.min(quad.x1, hole.x1), z0: Math.max(quad.z0, hole.z0), z1: Math.min(quad.z1, hole.z1) };
    return around(quad, inside).filter(({ x0, x1, z0, z1 }) => x0 < x1 && z0 < z1);
  }), quads);
}

function keepOutside<T extends { readonly x: number; readonly z: number }>(ground: Quad, standing: T[]): void {
  standing.splice(0, standing.length, ...standing.filter(({ x, z }) => !inQuad(ground, x, z)));
}

function plotOf({ x, z, rotY, w, d }: Building): Quad {
  return boundsOf({ x, z, rotY }, [-w / 2, w / 2], [-d, 0]);
}

function spanOf({ x, z, rotY, scale }: Placement): Quad {
  const half = (FENCE_PANEL * (typeof scale === "number" ? scale : scale[0])) / 2;
  return boundsOf({ x, z, rotY }, [-half, half], [0, 0]);
}

function spotOf({ x, z }: { readonly x: number; readonly z: number }): Spot {
  return [x, z];
}

function touchesFront({ x, z, rotY, w }: Building, px: number, pz: number): boolean {
  const [dx, dz] = [px - x, pz - z];
  const [across, ahead] = [dx * Math.cos(rotY) - dz * Math.sin(rotY), dx * Math.sin(rotY) + dz * Math.cos(rotY)];
  return Math.abs(across) < w / 2 - 0.3 && Math.abs(ahead) < 0.4;
}

export interface ParkedCar extends Placement {
  readonly asset: CarName;
  readonly tint: number;
}

export interface Moped extends Footing {
  readonly paint: number;
}

export interface Relief {
  readonly roads: Pick<Roads, "heightOn">;
  readonly paved: readonly Quad[];
  readonly blocks: readonly Quad[];
  readonly bands: readonly Band[];
  readonly climbs: readonly Building[];
  readonly yards: readonly Quad[];
  readonly heightAt: (x: number, z: number) => number;
}

export function levelAt({ roads, paved, blocks, bands, climbs, yards, heightAt }: Relief, x: number, z: number): number {
  for (const climb of climbs) {
    const height = climbAt(climb, x, z);
    if (height !== null) return height;
  }
  const isOn = (q: Quad) => inQuad(q, x, z);
  if (yards.some(isOn)) return ROAD_Y;
  return roads.heightOn(x, z) ?? (paved.some(isOn) || blocks.some(isOn) || bands.some((band) => isInBand(band, x, z)) ? BLOCK_Y : heightAt(x, z));
}

function isStretched({ kind, address }: Design): boolean {
  return kind === "shop" && address === null;
}

export class TownPlan implements Relief {
  readonly placements: Placement[] = [];
  readonly barriers: Placement[] = [];
  readonly buildings: Building[] = [];
  readonly shops: Shop[] = [];
  readonly entrances: Entrance[] = [];
  readonly glows: Glow[] = [];
  readonly blocks: Quad[] = [];
  readonly bands: Band[] = [];
  readonly paved: Quad[] = [];
  readonly climbs: Building[] = [];
  readonly yards: Quad[] = [];
  readonly lawns: Quad[] = [];
  readonly things: ThingHome[] = [];
  readonly parked: ParkedCar[] = [];
  readonly mopeds: Moped[] = [];
  cellar: Cellar | null = null;
  readonly paths: { readonly points: readonly Spot[]; readonly width: number }[] = [];
  readonly rnd = seeded(2027);

  constructor(
    readonly lines: TownLines,
    readonly surfaces: GroundPainter,
    readonly roads: Pick<Roads, "heightOn">,
    readonly heightAt: (x: number, z: number) => number,
  ) {}

  groundAt(x: number, z: number): number {
    return levelAt(this, x, z);
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rnd() * list.length)]!;
  }

  put(asset: string, x: number, z: number, rotY = 0, scale: Placement["scale"] = 1, extra: Partial<Placement> = {}): void {
    this.placements.push({ asset, x, y: this.groundAt(x, z), z, rotY, scale, ...extra });
  }

  park(car: CarName, x: number, z: number, rotY: number): void {
    this.parked.push({ asset: car, x, y: this.groundAt(x, z), z, rotY, scale: 1, tint: this.pick(FLEET[car].paints) });
  }

  lamp(x: number, z: number, rotY = 0): void {
    if (isInShopsWay(this.entrances, x, z) || this.placements.some((other) => other.asset === "lamp" && Math.hypot(other.x - x, other.z - z) < LAMP.apart)) return;
    this.put("lamp", x, z, rotY);
    this.glows.push({ x, z, radius: LAMP.radius, color: THEME.lamplight, strength: 0.6, isLamp: true });
  }

  block(quad: Quad, holes: readonly Quad[] = []): void {
    for (const part of carveOut([quad], holes)) {
      this.blocks.push(part);
      this.surfaces.rect(part, BLOCK_Y, "pavers", THEME.stone);
    }
  }

  band(band: Band): void {
    this.bands.push(band);
    paintBand(this.surfaces, band, BLOCK_Y, "pavers", THEME.stone);
  }

  courtyard(quad: Quad, trees: number, holes: readonly Quad[] = []): void {
    for (const part of carveOut([quad], holes)) this.surfaces.rect(part, LANE_Y, "lawn", THEME.lawn);
    const isWide = quad.x1 - quad.x0 > quad.z1 - quad.z0;
    for (let i = 0; i < trees; i += 1) {
      const t = (i + 0.3 + this.rnd() * 0.4) / trees;
      const [u, v] = isWide ? [t, 0.35 + this.rnd() * 0.3] : [0.35 + this.rnd() * 0.3, t];
      this.put(this.pick(STREET_TREES), quad.x0 + (quad.x1 - quad.x0) * u, quad.z0 + (quad.z1 - quad.z0) * v, this.rnd() * 6, 0.75 + this.rnd() * 0.2, { isShadowless: true });
    }
  }

  lane(points: readonly Spot[], width: number): void {
    this.surfaces.path(points, width, LANE_Y, "herringbone", THEME.cobble);
  }

  path(points: readonly Spot[], width: number): void {
    this.surfaces.path(points, width, GROUND_Y + 0.025, "gravel", THEME.gravel);
    this.paths.push({ points, width });
  }

  fence([x0, z0]: Spot, [x1, z1]: Spot): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const panels = Math.ceil(length / FENCE_PANEL);
    for (let i = 0; i < panels; i += 1) {
      const t = (i + 0.5) / panels;
      this.put("fence", x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, Math.atan2(z0 - z1, x1 - x0), [length / panels / FENCE_PANEL, 1, 1]);
    }
  }

  hedge([x0, z0]: Spot, [x1, z1]: Spot): void {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const bushes = Math.round(length / HEDGE);
    for (let i = 0; i < bushes; i += 1) {
      const share = (i + 0.5) / bushes;
      this.put("hedge", x0 + (x1 - x0) * share, z0 + (z1 - z0) * share, Math.atan2(z0 - z1, x1 - x0), [length / bushes / HEDGE, 1, 1]);
    }
  }

  vacate(ground: Quad): void {
    const beside = ({ x0, x1 }: Quad, narrowest: number) => ([[x0, ground.x0 - PARTY_GAP], [ground.x1 + PARTY_GAP, x1]] as const).filter(([from, to]) => to - from >= narrowest);
    for (const fence of this.placements.filter((placement) => placement.asset === "fence" && overlaps(spanOf(placement), ground))) {
      this.placements.splice(this.placements.indexOf(fence), 1);
      for (const [from, to] of beside(spanOf(fence), SHORTEST_FENCE)) this.fence([from, fence.z], [to, fence.z]);
    }
    keepOutside(ground, this.placements);
    keepOutside(ground, this.glows);
    for (const house of this.buildings.filter((building) => overlaps(plotOf(building), ground))) {
      this.buildings.splice(this.buildings.indexOf(house), 1, ...beside(plotOf(house), NARROWEST).map(([from, to]) => ({ ...house, x: (from + to) / 2, w: to - from })));
    }
  }

  bollards([x0, z0]: Spot, [x1, z1]: Spot): Placement[] {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const count = Math.ceil(length / BOLLARD_STEP);
    const inset = BOLLARD_INSET / length;
    return Array.from({ length: count + 1 }, (_, i): Placement => {
      const t = inset + ((1 - 2 * inset) * i) / count;
      const [x, z] = [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
      return { asset: "bollard", x, y: this.groundAt(x, z), z, rotY: 0, scale: 1, isShadowless: true };
    });
  }

  build(building: Building): void {
    this.buildings.push(building);
    if (hasShop(building)) {
      const shop = planShop(building);
      this.shops.push(shop);
      this.entrances.push(shop);
    }
    for (const hall of planHalls([building])) {
      this.entrances.push(...hall.plan.entrances.map((doorX) => ({ ...hall, doorX })));
      for (const pit of pitsOf(hall)) this.surfaces.dig(pit);
    }
    if (building.sign < 0) return;
    const reach = building.w * 0.6;
    this.glows.push({ ...toWorldSpot(building, 0, 1.1), radius: reach, color: 0xffa95c, strength: 0.32, clip: boundsOf(building, [-reach, reach], [0, reach + 1.1]) });
  }

  landmark(kind: LandmarkKind | AccentKind, x: number, z: number, rotY: number, w: number, d: number, color: number): Building {
    const building: Building = { ...designPlot("cinema", this.rnd), wall: "stone", sign: -1, kind, x, z, rotY, w, d, color };
    this.buildings.push(building);
    return building;
  }

  gate(name: Gate, x: number, z: number, rotY: number): void {
    const gate: Building = { ...designPlot("cinema", this.rnd), wall: "stone", kind: "gate", x, z, rotY, w: 9.2, d: 3.6, color: 0xb98767, sign: BOARDS.indexOf(name) };
    this.buildings.push(gate);
  }

  row(from: Spot, to: Spot, plots: readonly Plot[]): readonly Joint[] {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    const rotY = Math.atan2(-dz, dx);
    const at = (along: number, back = 0): Spot => [from[0] + dx * along + dz * back, from[1] + dz * along - dx * back];
    const line: (Design | "gap" | "cellar")[] = [];
    let spare = length;
    for (let i = 0; spare >= NARROWEST; i += 1) {
      const wanted = plots[i % plots.length]!;
      const isBuilt = line.some((item) => item === wanted || (typeof item !== "string" && item.address === wanted));
      const plot = !isBuilt ? wanted : wanted === "cellar" ? "gap" : isAddress(wanted) ? OPEN_HOUSES[wanted].style : wanted;
      if (plot === "gap" || plot === "cellar") {
        if (plot === "gap" && spare < GAP_WIDTH + NARROWEST) continue;
        line.push(plot);
        spare -= GAP_WIDTH;
        continue;
      }
      const design = designPlot(plot, this.rnd);
      if (!isStretched(design) && design.w + PARTY_GAP > spare) continue;
      const w = Math.min(design.w, spare - PARTY_GAP);
      line.push({ ...design, w });
      spare -= w + PARTY_GAP;
    }
    const houses = line.filter((item) => typeof item !== "string" && isStretched(item)).length;
    const joints: Joint[] = [];
    let along = 0;
    for (const item of line) {
      const [jointX, jointZ] = at(along);
      if (along > 0) joints.push({ x: jointX, z: jointZ, rotY });
      if (typeof item === "string") {
        const taken = item === "cellar" ? WELL_WIDTH + 0.06 : 0;
        const [x, z] = at(along + (GAP_WIDTH + taken) / 2, 1.8);
        const tree = this.pick(STREET_TREES);
        this.put(item === "cellar" ? NARROW_TREE : tree, x, z, this.rnd() * 6, 0.86);
        this.fence(at(along + (item === "cellar" ? BESIDE_THE_CABINET : 0), 0.3), at(along + GAP_WIDTH, 0.3));
        if (item === "cellar") this.#dig(this.buildings.at(-1)!);
        along += GAP_WIDTH;
        continue;
      }
      const w = isStretched(item) ? item.w + spare / houses : item.w;
      const [x, z] = at(along + (w + PARTY_GAP) / 2);
      this.build({ ...item, w, x, z, rotY });
      along += w + PARTY_GAP;
    }
    return joints;
  }

  #dig(house: Building): void {
    const cellar = digCellar(house);
    this.cellar = cellar;
    this.surfaces.dig(cellar.well);
    for (const part of ["cellar_steps", "cellar_railing"]) this.put(part, ...spotOf(toWorldSpot(house, house.w / 2, 0)), house.rotY);
    this.glows.push({ ...toWorldSpot(house, house.w / 2 + 0.3, HATCH.out), radius: HATCH_LIGHT.radius, color: THEME.lamplight, strength: HATCH_LIGHT.strength, clip: cellar.well });
  }

  furnish(joints: readonly Joint[], out: number, assets: readonly (string | null)[]): void {
    joints.forEach(({ x, z, rotY }, i) => {
      const asset = assets[i % assets.length]!;
      if (!asset) return;
      const [px, pz] = [x + Math.sin(rotY) * out, z + Math.cos(rotY) * out];
      if (isInShopsWay(this.entrances, px, pz)) return;
      if (asset === "lamp") this.lamp(px, pz, rotY);
      else if (asset === "planter") {
        if (!this.placements.some((other) => other.asset !== "fence" && Math.hypot(other.x - px, other.z - pz) < ROOM_FOR_PLANTER)) this.plant(px, pz, rotY, 0.62);
      }
      else if (STREET_TREES.some((tree) => tree === asset)) this.tree(asset, px, pz, rotY, 0.74);
      else this.put(asset, px, pz, rotY);
    });
  }

  tree(asset: string, x: number, z: number, rotY: number, scale: number): void {
    this.put(asset, x, z, rotY, scale);
    this.put("tree_pit", x, z, 0, 1, { isShadowless: true });
  }

  plant(x: number, z: number, rotY: number, scale = 1): void {
    this.put("planter", x, z, rotY, scale);
    for (const side of [-0.6, 0.6]) this.put("hydrangea", x + side * scale * Math.cos(rotY), z - side * scale * Math.sin(rotY), side * 3, 0.62 * scale, { y: this.groundAt(x, z) + 0.4 * scale });
  }

  parkBikes(name: string, x: number, z: number, rotY = 0): void {
    this.put("bike_rack", x, z, rotY);
    BIKE_RACK.slots.forEach((slot, i) => {
      const [px, pz] = [x + slot * Math.cos(rotY), z - slot * Math.sin(rotY)];
      this.things.push({ id: `bicycle:${name}-${i + 1}`, x: px, y: this.groundAt(px, pz), z: pz, rotY: i === 1 ? rotY + Math.PI : rotY });
    });
  }

  overhead(asset: string, near: Spot, far: Spot): void {
    if (![near, far].every(([x, z]) => this.buildings.some((b) => touchesFront(b, x, z)))) return;
    const span = Math.hypot(far[0] - near[0], far[1] - near[1]);
    this.put(asset, (near[0] + far[0]) / 2, (near[1] + far[1]) / 2, Math.atan2(near[1] - far[1], far[0] - near[0]), [span / ROPE_SPAN, 1, 1], { isShadowless: true });
  }

  skyline(from: Spot, to: Spot, lift: number, closed = 0.7): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const [dx, dz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
    let along = 0;
    for (;;) {
      const design = designPlot("backdrop", this.rnd);
      if (along + design.w > length) return;
      const middle = along + design.w / 2;
      const footing = { x: from[0] + dx * middle, z: from[1] + dz * middle, rotY: Math.atan2(-dz, dx) };
      const plot = plotOf({ ...design, ...footing });
      const isTaken = this.buildings.some((b) => overlaps(plotOf(b), plot));
      if (!isTaken) this.buildings.push({ ...design, ...footing, kind: lift === 0 ? "backdrop" : "horizon", floors: design.floors + lift });
      along += isTaken ? STEP_ASIDE : design.w + (this.rnd() < closed ? PARTY_GAP : 2 + this.rnd() * 4);
    }
  }
}
