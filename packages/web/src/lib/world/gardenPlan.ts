import type { ThingHome } from "../things/thing.ts";
import { BIKE_RACK } from "./bikeRack.ts";
import { GROUND_Y } from "./cityPlan.ts";
import { GroundGrid } from "./groundGrid.ts";
import { hidesOffice, lineAvenues, PATH_DRIFTS, plantGroves, SHADY_BED, sowDrifts, type Species, SPECIES, SUNNY_BED } from "./gardenPlanting.ts";
import type { OfficePlan } from "./officePlan.ts";
import { layPark, type ParkLayout, POND, type Spot, type Walk } from "./parkLayout.ts";
import type { Place } from "./place.ts";
import { type Disc, type Glow, type GroundPainter, type Placement, type Quad, SHRUBS } from "./plan.ts";
import { seeded } from "./random.ts";
import { THEME } from "./theme.ts";

const PATIO_POST = 1;
const PAVED_Y = GROUND_Y + 0.036;
const PATH_Y = GROUND_Y + 0.025;
const LAMP_GLOW = 0xffb765;
const LAMP_STEP = 9.5;
const BED = 1.75;
const WALL_CLEARANCE = 0.45;
const STRIDE = 0.25;
const DRIFT_GAP = 7;
const ROOM_AROUND = { lamp: 0.25, bench: 1, picnic_table: 1.2, log_seat: 1, litter_bin: 0.35, picnic_blanket: 1.4, hammock: 1.8, vegetable_bed: 1 } as const;
const PARASOLS = [0xf3e6cf, 0xd98663, 0x9fb79a] as const;

export interface Garden {
  readonly placements: readonly Placement[];
  readonly glows: readonly Glow[];
  readonly shaggy: readonly Disc[];
  readonly bare: readonly Quad[];
  readonly paved: readonly Quad[];
  readonly clearings: readonly Disc[];
  readonly walks: readonly Walk[];
  readonly site: Quad;
  readonly pond: Disc | null;
  readonly things: readonly ThingHome[];
}

function* pace(points: readonly Spot[], step: number, from = 0): Generator<{ readonly x: number; readonly z: number; readonly nx: number; readonly nz: number }> {
  let left = from;
  for (let i = 1; i < points.length; i += 1) {
    const [[x0, z0], [x1, z1]] = [points[i - 1]!, points[i]!];
    const length = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length];
    for (; left <= length; left += step) yield { x: x0 + dx * left, z: z0 + dz * left, nx: -dz, nz: dx };
    left -= length;
  }
}

class Gardener {
  readonly placements: Placement[] = [];
  readonly glows: Glow[] = [];
  readonly shaggy: Disc[] = [];
  readonly bare: Quad[] = [];
  readonly paved: Quad[] = [];
  readonly clearings: Disc[] = [];
  readonly things: ThingHome[] = [];
  readonly #taken: GroundGrid;
  readonly #random = seeded(97);
  readonly #plan: OfficePlan;
  readonly #place: Place;
  readonly #ground: GroundPainter;

  constructor(plan: OfficePlan, place: Place, ground: GroundPainter) {
    this.#plan = plan;
    this.#place = place;
    this.#ground = ground;
    const { garden, walkable, raised } = place.plan;
    this.#taken = new GroundGrid({ ...garden, x1: walkable.x1 - 0.5 });
    for (const quad of plan.indoor) this.#taken.build(quad, WALL_CLEARANCE);
    for (const quad of raised) this.#taken.take(quad);
  }

  put(asset: string, x: number, z: number, rotY = 0, scale: Placement["scale"] = 1, { y = this.#place.sampleGroundY(x, z), ...extra }: Partial<Placement> = {}): void {
    this.placements.push({ asset, x, y, z, rotY, scale, ...extra });
  }

  keep(x: number, z: number, r: number): void {
    this.#taken.takeDisc(x, z, r);
  }

  fence(quad: Quad): void {
    this.#taken.take(quad, 0.3);
  }

  isFree(x: number, z: number, r: number): boolean {
    return this.#taken.isFree(x, z, r);
  }

  pave(quad: Quad, kind: "herringbone" | "deck", color: number): void {
    this.#ground.rect(quad, PAVED_Y, kind, color, 0.06);
    this.paved.push(quad);
    this.#taken.take(quad);
  }

  clear({ x, z, r }: Disc): void {
    this.#ground.disc(x, z, r, r, PATH_Y + 0.004, "gravel", THEME.gravel);
    this.clearings.push({ x, z, r });
    this.keep(x, z, r);
  }

  lay({ points, width }: Walk): void {
    this.#ground.path(points, width, PATH_Y, "gravel", THEME.gravel);
    for (const { x, z } of pace(points, 0.6)) this.keep(x, z, width / 2 + 0.05);
  }

  stand(asset: keyof typeof ROOM_AROUND, x: number, z: number, rotY = 0, isPaved = false): void {
    const isLamp = asset === "lamp";
    this.put(asset, x, z, rotY, isLamp ? 0.8 : 1, isPaved ? { y: PAVED_Y } : {});
    this.keep(x, z, ROOM_AROUND[asset]);
    if (isLamp) this.glows.push({ x, z, radius: 5, color: LAMP_GLOW, strength: 0.9 });
  }

  tree(species: Species, x: number, z: number): boolean {
    const { asset, r, scale } = species;
    const isPastFence = x > this.#place.plan.walkable.x1;
    if (!isPastFence && (hidesOffice(this.#taken, x, z, species) || !this.isFree(x, z, 0.45))) return false;
    this.put(asset, x, z, this.#random() * Math.PI * 2, scale * (0.9 + this.#random() * 0.2));
    this.keep(x, z, r * 0.3);
    return true;
  }

  grove(species: Species, spots: readonly Spot[]): void {
    for (const [i, [x, z]] of spots.entries()) {
      if (!this.tree(species, x, z)) continue;
      this.shaggy.push({ x, z, r: species.r });
      for (const [asset, reach] of [[i % 3 === 0 ? "bush_a" : "fern", 1.6], ["fern", 0.9], ["fern", 1.3]] as const) {
        const angle = this.#random() * Math.PI * 2;
        this.bloom(asset, x + Math.cos(angle) * reach, z + Math.sin(angle) * reach, 0.75 + this.#random() * 0.2);
      }
    }
  }

  bloom(asset: string, x: number, z: number, scale: Placement["scale"], rotY = this.#random() * Math.PI * 2): void {
    const isShrub = SHRUBS.has(asset);
    if (!this.isFree(x, z, isShrub ? 0.4 : 0.12)) return;
    this.put(asset, x, z, rotY, scale, { y: GROUND_Y, isShadowless: !isShrub });
    this.keep(x, z, isShrub ? 0.4 : 0.04);
  }

  border(): void {
    let first = 0;
    for (const { x, z, length, nx, nz } of this.#plan.outsideWalls()) {
      if (length < 2) continue;
      const [ox, oz] = [-nx, -nz];
      const [tx, tz] = [Math.abs(nz), Math.abs(nx)];
      const at = (along: number, out: number): Spot => [x + ox * out + tx * along, z + oz * out + tz * along];
      const [[ax, az], [bx, bz]] = [at(-length / 2, 0.2), at(length / 2, BED)];
      const quad: Quad = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
      first += 1;
      for (const { asset, at: along, row, scale } of sowDrifts(length, oz > 0 || ox !== 0 ? SUNNY_BED : SHADY_BED, first, 0.15)) {
        const [px, pz] = at(along - length / 2, SHRUBS.has(asset) ? 1.15 : 0.8 + row * 0.55);
        if (asset === "hedge") this.bloom(asset, px, pz, [0.76, 0.8, 0.9], Math.atan2(ox, oz));
        else this.bloom(asset, px, pz, scale);
      }
      this.#ground.rect(quad, GROUND_Y + 0.02, "soil", THEME.soil);
      this.bare.push({ x0: quad.x0 + 0.25, x1: quad.x1 - 0.25, z0: quad.z0 + 0.25, z1: quad.z1 - 0.25 });
    }
  }

  fringe({ points, width }: Walk): void {
    const steps = [...pace(points, STRIDE)];
    for (const side of [-1, 1]) {
      for (const { asset, at, row, scale } of sowDrifts((steps.length - 1) * STRIDE, PATH_DRIFTS, side + 1, DRIFT_GAP)) {
        const step = steps[Math.min(steps.length - 1, Math.round(at / STRIDE))]!;
        const out = side * (width / 2 + 0.42 + row * 0.5);
        this.bloom(asset, step.x + step.nx * out, step.z + step.nz * out, scale);
      }
    }
  }

  light({ points, width }: Walk): void {
    for (const { x, z, nx, nz } of pace(points, LAMP_STEP, 4)) {
      const [lx, lz] = [x + nx * (width / 2 + 0.4), z + nz * (width / 2 + 0.4)];
      if (this.isFree(lx, lz, 0.2)) this.stand("lamp", lx, lz, Math.atan2(nx, nz));
    }
  }
}

function furnishSite(gardener: Gardener, { patio, hall }: OfficePlan, site: Quad, surfaces: GroundPainter): void {
  surfaces.rect(site, GROUND_Y + 0.02, "soil", THEME.soil);
  surfaces.rect(patio, -0.01, "deck", THEME.oak, 0.34);
  surfaces.rect({ x0: hall.x1, x1: patio.x0, z0: patio.z0 + PATIO_POST, z1: patio.z1 - PATIO_POST }, -0.01, "deck", THEME.oak, 0.34);
  gardener.put("blueprint_table", patio.x1 + 5.2, patio.z1 - 0.4, 0.3 - Math.PI / 2, 0.95);
  for (let z = patio.z0 + 0.3; z < patio.z1; z += 2.1) gardener.put("site_frame", patio.x1 + 2.2, z + 0.8, Math.PI / 2, [0.66, 1, 1]);
  gardener.put("site_frame", patio.x0 + 2.2, patio.z0 - 1.3, 0, 1);
  gardener.put("site_frame", patio.x0 + 5.4, patio.z0 - 1.3, 0, 1);
  gardener.put("scaffold", patio.x1 + 3.4, patio.z0 + 0.5, Math.PI / 2);
  gardener.put("site_supplies", patio.x1 + 3.4, patio.z1 + 0.7, 0.15);
  gardener.put("crane", patio.x1 + 5.8, patio.z0 - 0.6, -0.55, 0.92);
  for (const [x, z, r] of [[site.x1 + 0.3, site.z1 - 1.4, -1.4], [site.x1 + 0.2, site.z1 - 4, -1.7], [patio.x0 + 2.5, site.z1 + 0.1, 0.1], [patio.x0 + 5, site.z1 + 0.1, -0.12]] as const) gardener.put("barrier", x, z, r);
  gardener.glows.push({ x: (patio.x0 + patio.x1) / 2, z: (patio.z0 + patio.z1) / 2, radius: 5.4, color: LAMP_GLOW, strength: 0.95 });
  gardener.fence(site);
}

function furnishEntrance(gardener: Gardener, { hall }: OfficePlan, { gate, forecourt, bicycles }: ParkLayout): void {
  const hallZ = (hall.z0 + hall.z1) / 2;
  const paving = { y: PAVED_Y };
  gardener.pave(forecourt, "herringbone", THEME.brick);
  gardener.pave({ x0: gate - 0.1, x1: hall.x0 - 0.1, z0: hallZ - 1.7, z1: hallZ + 1.7 }, "herringbone", THEME.brick);
  gardener.pave(bicycles, "herringbone", THEME.brick);
  const rackX = bicycles.x1 - 1;
  for (const z of [bicycles.z0 - 0.35, bicycles.z0 + 2.55]) {
    gardener.put("bike_rack", rackX, z, Math.PI / 2, 1, paving);
    for (const [i, slot] of BIKE_RACK.slots.entries()) {
      gardener.things.push({ id: `bicycle:entrance-${gardener.things.length + 1}`, x: rackX, ...paving, z: z - slot, rotY: i === 1 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  gardener.put("office_sign", gate + 0.9, hallZ - 3.6, -Math.PI / 2 + 0.2, 0.9);
  gardener.keep(gate + 0.9, hallZ - 3.6, 1.7);
  gardener.stand("bench", forecourt.x1 - 0.55, hallZ - 3.2, -Math.PI / 2, true);
  for (const side of [-1, 1]) {
    gardener.put("topiary", hall.x0 - 0.9, hallZ + side * 1.95, 0, 1, paving);
    gardener.stand("lamp", forecourt.x0 + 0.5, hallZ + side * 2.2, 0, true);
    gardener.tree(SPECIES.cherry, gate + 1, hallZ + side * 6.6);
  }
}

function furnishTerrace(gardener: Gardener, plan: OfficePlan, { terrace }: ParkLayout): void {
  const { x0, x1, z0, z1 } = terrace;
  gardener.pave(terrace, "deck", THEME.oak);
  const [middle, tableZ] = [(x0 + x1) / 2, (z0 + z1) / 2 - 0.4];
  const tables = plan.southDoor === null ? [-3, 0, 3] : [-3, 3];
  for (const [i, dx] of tables.entries()) {
    gardener.stand("picnic_table", middle + dx, tableZ, dx * 0.03, true);
    gardener.put("parasol", middle + dx, tableZ, dx, 1, { y: PAVED_Y, tint: PARASOLS[i % PARASOLS.length]! });
  }
  for (const side of [-1, 1]) {
    const planterX = middle + side * 3;
    gardener.put("planter", planterX, z1 - 0.55, 0, 1, { y: PAVED_Y });
    for (const dx of [-0.6, 0.6]) gardener.put("bush_a", planterX + dx, z1 - 0.55, dx * 3, 0.62, { y: PAVED_Y + 0.4 });
    gardener.stand("lamp", middle + side * 1.35, z1 - 0.5, 0, true);
  }
}

function digPond(gardener: Gardener, { x, z, r }: Disc, shore: Disc, surfaces: GroundPainter): void {
  const rnd = seeded(31);
  surfaces.disc(x, z, POND.halfLength, POND.halfWidth, GROUND_Y + 0.03, "water", THEME.water, 0.09, 0.8);
  for (let k = 0; k < 22; k += 1) {
    const a = (k / 22) * Math.PI * 2 + rnd() * 0.12;
    const wobble = 1.04 + 0.09 * (Math.sin(a * 2 + 0.8) * 0.6 + Math.sin(a * 3 + 1.84) * 0.4);
    const [px, pz] = [x + Math.cos(a) * POND.halfLength * wobble, z + Math.sin(a) * POND.halfWidth * wobble];
    const isBack = Math.sin(a) < -0.2;
    if (isBack && k % 3 === 0) gardener.put("reeds", px, pz, a, 0.95);
    else if (isBack && k % 3 === 1) gardener.put("fern", px, pz, a, 0.8);
    else gardener.put(k % 3 ? "rocks_b" : "rocks_a", px, pz, a * 3, 0.45 + rnd() * 0.32);
  }
  gardener.put("lily", x - 1.2, z - 0.6, 0.4, 1.2, { y: GROUND_Y + 0.045 });
  gardener.put("lily", x + 1.3, z - 0.7, 2.4, 1, { y: GROUND_Y + 0.045 });
  gardener.put("rubber_duck", x + 0.5, z + 0.5, 0.7, 0.95, { y: GROUND_Y - 0.06 });
  gardener.glows.push({ x, z, radius: 5, color: 0x7fd8ff, strength: 0.4 });
  gardener.keep(x, z, r);
  const toWater = Math.atan2(x - shore.x, z - shore.z);
  for (const turn of [-0.62, 0.62]) {
    const [bx, bz] = [shore.x - Math.sin(toWater + turn) * 1.15, shore.z - Math.cos(toWater + turn) * 1.15];
    gardener.stand("bench", bx, bz, toWater + turn * 0.5);
  }
}

function growVegetables(gardener: Gardener, { bicycles, westWalk, southWalk }: ParkLayout): void {
  for (let i = 0, z = bicycles.z1 + 2.2; i < 3 && z < southWalk - 3; i += 1, z += 3) gardener.stand("vegetable_bed", westWalk + 2, z, Math.PI / 2);
}

function seatPeople(gardener: Gardener, { glade, lookout, lawn, shore, forecourt, southWalk, walks, site }: ParkLayout): void {
  const [lawnX, lawnZ] = [(lawn.x0 + lawn.x1) / 2, (lawn.z0 + lawn.z1) / 2];
  const blanket = { x: lawnX - 1.6, z: lawnZ - 0.4 };
  gardener.stand("picnic_blanket", blanket.x, blanket.z, 0.12);
  gardener.bare.push({ x0: blanket.x - 1.05, x1: blanket.x + 1.05, z0: blanket.z - 0.9, z1: blanket.z + 0.9 });
  gardener.stand("hammock", lawnX + 2.6, lawnZ + 1, -0.7);
  gardener.stand("litter_bin", forecourt.x0 + 1.3, forecourt.z0 + 0.5, 0, true);
  gardener.stand("litter_bin", lookout.x - 1.5, lookout.z + 1.4);
  if (shore) gardener.stand("litter_bin", shore.x - 2.1, shore.z - 0.6);
  gardener.stand("picnic_table", glade.x, glade.z, 0.35);
  gardener.stand("log_seat", glade.x - 1.9, glade.z + 1, 1.2);
  gardener.stand("bench", lookout.x + 0.9, lookout.z + 0.6, Math.PI);
  for (let x = lawn.x0; x < site.x0; x += 11.2) if (gardener.isFree(x, southWalk + 1.45, 0.5)) gardener.stand("bench", x, southWalk + 1.45, Math.PI);
  for (const walk of walks) gardener.light(walk);
}

export function planGarden(plan: OfficePlan, place: Place, surfaces: GroundPainter): Garden {
  const { garden, walkable } = place.plan;
  const park = layPark(plan, place);
  const gardener = new Gardener(plan, place, surfaces);
  const { walks, pond, shore, glade, lookout, site } = park;
  furnishSite(gardener, plan, site, surfaces);
  furnishEntrance(gardener, plan, park);
  furnishTerrace(gardener, plan, park);
  for (const walk of walks) gardener.lay(walk);
  for (const pocket of [glade, lookout, ...(shore ? [shore] : [])]) gardener.clear(pocket);
  if (pond && shore) digPond(gardener, pond, shore, surfaces);
  growVegetables(gardener, park);
  seatPeople(gardener, park);
  for (const { species, spots } of lineAvenues(garden, walkable.x1, park)) for (const [x, z] of spots) gardener.tree(species, x, z);
  for (const { species, spots } of plantGroves(park)) gardener.grove(species, spots);
  gardener.border();
  for (const walk of walks) gardener.fringe(walk);
  const { placements, glows, shaggy, bare, paved, clearings, things } = gardener;
  return { placements, glows, shaggy, bare, paved, clearings, walks, site, pond, things };
}
