import type { ThingHome } from "../things/thing.ts";
import { GROUND_Y } from "./cityPlan.ts";
import { type Bed, BED_MODULE, hidesOffice, PATH_DRIFTS, plantBed, SHADY_BED, type Species, SUNNY_BED } from "./gardenPlanting.ts";
import { GroundGrid } from "./groundGrid.ts";
import type { OfficePlan } from "./officePlan.ts";
import type { Spot, Walk } from "./parkLayout.ts";
import type { Place } from "./place.ts";
import { type Disc, type Glow, type GroundPainter, type Placement, type Quad, SHRUBS } from "./plan.ts";
import { seeded } from "./random.ts";
import { THEME } from "./theme.ts";

export const PAVED_Y = GROUND_Y + 0.036;
export const ON_PAVING = { y: PAVED_Y } as const;
const CANDLE_GLOW = 0xff8630;
const PATH_Y = GROUND_Y + 0.028;
const MOWN = { y: GROUND_Y + 0.016, color: 0xb4de7c } as const;
const EDGING = { y: GROUND_Y + 0.022, width: 0.13 } as const;
const LAMP_STEP = 11;
const LAMP_SHIFTS = [0, 1, -1, 2, -2] as const;
const BED_DEPTH = 2.25;
const WALL_CLEARANCE = 0.45;
const STRIDE = 0.31;
const DRIFT_GAP = 7;
const PICKED_EVERY = 9;
const BESIDE = 0.26;
const ROOM_AROUND = {
  lamp: 0.25,
  bench: 1,
  picnic_table: 1.2,
  log_seat: 1,
  litter_bin: 0.35,
  picnic_blanket: 1.4,
  hammock: 3.4,
  vegetable_bed: 1,
  deck_chair: 0.6,
  book_box: 0.4,
  bird_bath: 0.5,
  bird_house: 0.2,
  bee_hive: 0.5,
  compost_bin: 0.7,
  tool_rack: 0.8,
  wheelbarrow: 0.8,
  sitting_steps: 3.6,
  boule_rack: 0.6,
  duck_feed: 0.45,
  lantern: 0.15,
  light_pole: 0.2,
} as const;

export interface Garden {
  readonly placements: readonly Placement[];
  readonly glows: readonly Glow[];
  readonly shaggy: readonly Disc[];
  readonly bare: readonly Quad[];
  readonly paved: readonly Quad[];
  readonly clearings: readonly Disc[];
  readonly walks: readonly Walk[];
  readonly site: Quad;
  readonly mooring: Disc;
  readonly pond: Disc | null;
  readonly things: readonly ThingHome[];
}

interface Pace {
  readonly x: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
}

function* pace(points: readonly Spot[], step: number, from = 0): Generator<Pace> {
  let left = from;
  for (let i = 1; i < points.length; i += 1) {
    const [[x0, z0], [x1, z1]] = [points[i - 1]!, points[i]!];
    const length = Math.hypot(x1 - x0, z1 - z0);
    const [dx, dz] = [(x1 - x0) / length, (z1 - z0) / length];
    for (; left <= length; left += step) yield { x: x0 + dx * left, z: z0 + dz * left, nx: -dz, nz: dx };
    left -= length;
  }
}

export class Gardener {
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

  pave(quad: Quad, kind: "herringbone" | "deck" | "gravel", color: number): void {
    this.#ground.rect(quad, PAVED_Y, kind, color, 0.06);
    this.paved.push(quad);
    this.#taken.take(quad);
  }

  clear({ x, z, r }: Disc): void {
    this.#ground.disc(x, z, r + EDGING.width, r + EDGING.width, EDGING.y, "flat", THEME.stone);
    this.#ground.disc(x, z, r, r, PATH_Y + 0.004, "gravel", THEME.gravel);
    this.clearings.push({ x, z, r });
    this.keep(x, z, r);
  }

  lay({ points, width, isMown }: Walk): void {
    if (isMown) this.#ground.path(points, width, MOWN.y, "lawn", MOWN.color);
    else {
      this.#ground.path(points, width + EDGING.width * 2, EDGING.y, "flat", THEME.stone);
      this.#ground.path(points, width, PATH_Y, "gravel", THEME.gravel);
    }
    for (const { x, z } of pace(points, 0.6)) this.keep(x, z, width / 2 + 0.05);
  }

  stand(asset: keyof typeof ROOM_AROUND, x: number, z: number, rotY = 0, extra: Partial<Placement> = {}): void {
    this.put(asset, x, z, rotY, asset === "lamp" ? 0.8 : 1, extra);
    this.keep(x, z, ROOM_AROUND[asset]);
    if (asset === "lamp") this.glows.push({ x, z, radius: 5.6, color: THEME.lamplight, strength: 1, isLamp: true });
    if (asset === "lantern") this.glows.push({ x, z, radius: 2.6, color: CANDLE_GLOW, strength: 0.9 });
  }

  tree({ asset, r, height, scale }: Species, x: number, z: number): boolean {
    const isPastFence = x > this.#place.plan.walkable.x1;
    if (!isPastFence && (hidesOffice(this.#taken, x, z, height, r) || !this.isFree(x, z, 0.45))) return false;
    this.put(asset, x, z, this.#random() * Math.PI * 2, scale * (0.9 + this.#random() * 0.2));
    this.keep(x, z, r * 0.3);
    return true;
  }

  grove(species: Species, spots: readonly Spot[]): void {
    for (const [i, [x, z]] of spots.entries()) {
      if (!this.tree(species, x, z)) continue;
      this.shaggy.push({ x, z, r: species.r });
      for (const [asset, reach] of [[i % 3 > 0 ? "fern" : i % 2 > 0 ? "dogwood" : "bush_a", 1.6], ["fern", 0.9], ["fern", 1.3]] as const) {
        const angle = this.#random() * Math.PI * 2;
        this.bloom(asset, x + Math.cos(angle) * reach, z + Math.sin(angle) * reach, 0.75 + this.#random() * 0.2);
      }
    }
  }

  bloom(asset: string, x: number, z: number, scale: Placement["scale"], rotY = this.#random() * Math.PI * 2): boolean {
    const isShrub = SHRUBS.has(asset);
    if (!this.isFree(x, z, isShrub ? 0.4 : 0.12)) return false;
    this.put(asset, x, z, rotY, scale, { y: GROUND_Y, isShadowless: !isShrub });
    this.keep(x, z, isShrub ? 0.4 : 0.04);
    return true;
  }

  bed([x0, z0]: Spot, [x1, z1]: Spot, bed: Bed, first: number, depth: number): void {
    const length = Math.abs(x1 - x0) + Math.abs(z1 - z0);
    const [tx, tz] = [(x1 - x0) / length, (z1 - z0) / length];
    const at = (along: number, out: number): Spot => [x0 + tx * along - tz * out, z0 + tz * along + tx * out];
    for (const { asset, at: along, out, scale } of plantBed(length, bed, first, BED_MODULE)) {
      const [x, z] = at(along, out);
      if (asset === "hedge") this.bloom(asset, x, z, [scale * 0.95, scale, scale * 1.1], Math.atan2(-tz, tx));
      else this.bloom(asset, x, z, scale * (0.92 + this.#random() * 0.16));
    }
    const [[ax, az], [bx, bz]] = [at(0, 0), at(length, depth)];
    const quad: Quad = { x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz) };
    this.#ground.rect(quad, GROUND_Y + 0.02, "soil", THEME.soil);
    this.bare.push({ x0: quad.x0 + 0.25, x1: quad.x1 - 0.25, z0: quad.z0 + 0.25, z1: quad.z1 - 0.25 });
  }

  border(): void {
    for (const [i, { x, z, length, nx, nz }] of this.#plan.outsideWalls().filter((wall) => wall.length >= 2).entries()) {
      const [fromX, fromZ] = [x - nx * 0.2, z - nz * 0.2];
      const [halfX, halfZ] = [(-nz * length) / 2, (nx * length) / 2];
      this.bed([fromX - halfX, fromZ - halfZ], [fromX + halfX, fromZ + halfZ], nz > 0 ? SHADY_BED : SUNNY_BED, i, BED_DEPTH);
    }
  }

  fringe({ points, width }: Walk): void {
    let planted = 0;
    const steps = [...pace(points, STRIDE)];
    for (const side of [-1, 1]) {
      for (const { asset, at, out, scale } of plantBed((steps.length - 1) * STRIDE, PATH_DRIFTS, side + 1, DRIFT_GAP)) {
        const { x, z, nx, nz } = steps[Math.round(at / STRIDE)]!;
        const away = side * (width / 2 + out);
        const [atX, atZ] = [x + nx * away, z + nz * away];
        if (!this.bloom(asset, atX, atZ, scale)) continue;
        planted += 1;
        const [besideX, besideZ] = [atX - nz * BESIDE, atZ + nx * BESIDE];
        if (planted % PICKED_EVERY === 0 && this.isFree(besideX, besideZ, 0.12)) this.things.push({ id: `flower:path-${this.things.length}`, x: besideX, y: GROUND_Y, z: besideZ, rotY: planted });
      }
    }
  }

  light({ points, width, isMown }: Walk): void {
    const steps = [...pace(points, 1)];
    const beside = ({ x, z, nx, nz }: Pace, side: number) => ({ x: x + nx * side * (width / 2 + 0.45), z: z + nz * side * (width / 2 + 0.45), rotY: Math.atan2(nx * side, nz * side) });
    for (const [asset, side, from] of [[isMown ? "lantern" : "lamp", 1, Math.min(6, steps.length >> 1)], ["lantern", -1, 2]] as const) {
      for (let at = from; at < steps.length - 2; at += LAMP_STEP) {
        const spot = LAMP_SHIFTS.flatMap((shift) => [side, -side].map((way) => beside(steps[at + shift]!, way))).find(({ x, z }) => this.isFree(x, z, 0.2));
        if (spot) this.stand(asset, spot.x, spot.z, spot.rotY);
      }
    }
  }

  scatter({ x0, x1, z0, z1 }: Quad, gap: number, plant: (x: number, z: number) => void): void {
    for (let x = x0 + gap / 2; x < x1; x += gap) for (let z = z0 + gap / 2; z < z1; z += gap) plant(x + (this.#random() - 0.5) * gap * 0.7, z + (this.#random() - 0.5) * gap * 0.7);
  }
}
