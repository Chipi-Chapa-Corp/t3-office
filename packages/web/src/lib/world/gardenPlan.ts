import type { ThingHome } from "../things/thing.ts";
import { BIKE_RACK } from "./bikeRack.ts";
import { GROUND_Y } from "./cityPlan.ts";
import type { OfficePlan } from "./officePlan.ts";
import type { Place } from "./place.ts";
import type { Disc, Glow, GroundPainter, Placement, Quad } from "./plan.ts";
import { seeded } from "./random.ts";
import { THEME } from "./theme.ts";

export const POND = { halfLength: 3.05, halfWidth: 2.2 } as const;
const PATIO_POST = 1;
const VIEW_X = 0.636;
const VIEW_Z = 0.772;

interface Hero {
  readonly asset: string;
  readonly r: number;
  readonly height: number;
  readonly scale: number;
}

const HEROES: readonly Hero[] = [
  { asset: "pond", r: 3.3, height: 0, scale: 1 },
  { asset: "grand_oak", r: 3.6, height: 7.2, scale: 0.86 },
  { asset: "willow", r: 2.3, height: 4.6, scale: 0.88 },
  { asset: "cherry", r: 1.9, height: 3.6, scale: 1 },
  { asset: "birch", r: 1.4, height: 4.6, scale: 0.95 },
  { asset: "maple", r: 1.9, height: 4.4, scale: 0.95 },
  { asset: "pine_a", r: 1.7, height: 5.4, scale: 0.9 },
  { asset: "oak_a", r: 1.9, height: 4.4, scale: 0.95 },
  { asset: "birch_gold", r: 1.4, height: 4.6, scale: 0.9 },
  { asset: "cherry", r: 1.9, height: 3.6, scale: 0.9 },
  { asset: "pine_b", r: 1.4, height: 3.8, scale: 1 },
];
const SCATTER = [
  { asset: "bush_a", weight: 1.6, r: 0.75, min: 0.75, max: 1.15 },
  { asset: "bush_b", weight: 1.3, r: 0.75, min: 0.75, max: 1.1 },
  { asset: "tulips_a", weight: 2.4, r: 0.42, min: 0.9, max: 1.3 },
  { asset: "tulips_b", weight: 2.4, r: 0.42, min: 0.9, max: 1.3 },
  { asset: "lavender", weight: 2, r: 0.42, min: 0.9, max: 1.3 },
  { asset: "fern", weight: 1.4, r: 0.6, min: 0.7, max: 1 },
  { asset: "mushrooms", weight: 0.8, r: 0.45, min: 0.7, max: 1.1 },
  { asset: "rocks_a", weight: 0.7, r: 0.7, min: 0.6, max: 0.95 },
  { asset: "rocks_b", weight: 0.6, r: 0.5, min: 0.5, max: 0.9 },
] as const;
const SCATTER_COUNT = 300;
const WALL_BEDS = ["hedge", "lavender", "tulips_a", "bush_b", "hedge", "tulips_b", "fern", "lavender", "bush_a", "tulips_a"] as const;

export interface Garden {
  readonly placements: readonly Placement[];
  readonly glows: readonly Glow[];
  readonly bare: readonly Disc[];
  readonly shaggy: readonly Disc[];
  readonly paths: readonly { readonly points: readonly (readonly [number, number])[]; readonly width: number }[];
  readonly site: Quad;
  readonly pond: Disc | null;
  readonly things: readonly ThingHome[];
}

function southEdge(plan: OfficePlan, x: number, from: number, to: number): number {
  for (let z = to; z > from; z -= 0.4) if (plan.isIndoor(x, z)) return z;
  return from;
}

export function planGarden(plan: OfficePlan, place: Place, surfaces: GroundPainter): Garden {
  const { garden } = place.plan;
  const { hall, patio } = plan;
  const rnd = seeded(97);
  const placements: Placement[] = [];
  const glows: Glow[] = [];
  const bare: Disc[] = [];
  const shaggy: Disc[] = [];
  const put = (asset: string, x: number, z: number, rotY = 0, scale: Placement["scale"] = 1, extra: Partial<Placement> = {}) =>
    placements.push({ asset, x, y: place.sampleGroundY(x, z), z, rotY, scale, ...extra });
  const hallZ = (hall.z0 + hall.z1) / 2;

  const site: Quad = { x0: patio.x0 - 0.2, x1: patio.x1 + 7.6, z0: patio.z0 - 2.4, z1: patio.z1 + 2.4 };
  surfaces.rect(site, GROUND_Y + 0.02, "soil", THEME.soil);
  surfaces.rect(patio, -0.01, "deck", THEME.oak, 0.34);
  surfaces.rect({ x0: hall.x1, x1: patio.x0, z0: patio.z0 + PATIO_POST, z1: patio.z1 - PATIO_POST }, -0.01, "deck", THEME.oak, 0.34);
  put("blueprint_table", patio.x1 + 5.2, patio.z1 - 0.4, 0.3 - Math.PI / 2, 0.95);
  for (let z = patio.z0 + 0.3; z < patio.z1; z += 2.1) put("site_frame", patio.x1 + 2.2, z + 0.8, Math.PI / 2, [0.66, 1, 1]);
  put("site_frame", patio.x0 + 2.2, patio.z0 - 1.3, 0, 1);
  put("site_frame", patio.x0 + 5.4, patio.z0 - 1.3, 0, 1);
  put("scaffold", patio.x1 + 3.4, patio.z0 + 0.5, Math.PI / 2);
  put("site_supplies", patio.x1 + 3.4, patio.z1 + 0.7, 0.15);
  put("crane", patio.x1 + 5.8, patio.z0 - 0.6, -0.55, 0.92);
  for (const [x, z, r] of [[site.x1 + 0.3, site.z1 - 1.4, -1.4], [site.x1 + 0.2, site.z1 - 4, -1.7], [patio.x0 + 2.5, site.z1 + 0.1, 0.1], [patio.x0 + 5, site.z1 + 0.1, -0.12]] as const) put("barrier", x, z, r);
  glows.push({ x: (patio.x0 + patio.x1) / 2, z: (patio.z0 + patio.z1) / 2, radius: 5.4, color: 0xffb765, strength: 0.95 });

  const gate = place.pickupRoad.kerbX + garden.x0 - place.plan.roads[0]!.x1;
  const arrival = (gate + hall.x0) / 2;
  surfaces.rect({ x0: gate - 0.1, x1: hall.x0 - 0.1, z0: hallZ - 1.5, z1: hallZ + 1.5 }, GROUND_Y + 0.03, "herringbone", THEME.brick, 0.06);
  const lounge: Quad = { x0: arrival - 2, x1: arrival + 2, z0: hallZ - 3.2, z1: hallZ + 3.2 };
  surfaces.rect(lounge, GROUND_Y + 0.036, "herringbone", THEME.brick, 0.06);
  const paving = { y: GROUND_Y + 0.036 };
  put("office_sign", gate + 1.2, hallZ - 2.6, -Math.PI / 2 + 0.2, 0.9);
  const rack = { x: arrival + 0.4, z: lounge.z1 - 0.7 };
  put("bike_rack", rack.x, rack.z, 0, 1, paving);
  const things = [
    ...BIKE_RACK.slots.map((slot, i): ThingHome => ({ id: `bicycle:entrance-${i + 1}`, x: rack.x + slot, ...paving, z: rack.z, rotY: i === 1 ? Math.PI : 0 })),
    { id: "ball:entrance", x: arrival - 0.5, ...paving, z: lounge.z0 + 0.5, rotY: 0 },
  ];
  put("bench", arrival + 0.6, lounge.z0 + 0.4, 0, 1, paving);
  for (const z of [hallZ - 1.9, hallZ + 1.9]) {
    put("topiary", hall.x0 - 0.8, z, 0, 1);
    put("lamp", arrival - 1.6, z > hallZ ? z + 0.9 : z - 0.9, 0, 0.8, paving);
    glows.push({ x: arrival - 1.6, z, radius: 5, color: 0xffb765, strength: 0.9 });
  }

  const trail: (readonly [number, number])[] = [[arrival, lounge.z1 - 0.2]];
  const reach = garden.z1 - 1.8;
  const columns: number[] = [];
  for (let x = hall.x0 - 1; x <= patio.x0 + 3; x += 1) columns.push(Math.min(reach, southEdge(plan, x, hall.z1, garden.z1) + 3.2));
  columns.forEach((_, i) => {
    let sum = 0;
    for (let k = -4; k <= 4; k += 1) sum += Math.max(columns[Math.max(0, Math.min(columns.length - 1, i + k))]!, columns[i]! - 0.6);
    const x = hall.x0 - 1 + i;
    trail.push([x, Math.min(reach, sum / 9 + Math.sin(x * 0.55) * 0.45)]);
  });
  surfaces.path(trail, 1.35, GROUND_Y + 0.025, "gravel", THEME.gravel);
  for (const [x, z] of trail) bare.push({ x, z, r: 0.85 });
  trail.forEach(([x, z], i) => {
    if (i % 6 !== 3) return;
    put("lamp", x, z + 1.05, 0, 0.72);
    glows.push({ x, z: z + 1.05, radius: 4.6, color: 0xffb765, strength: 0.85 });
    bare.push({ x, z: z + 1.05, r: 0.2 });
  });

  bare.push({ x: arrival, z: hallZ, r: 4.4 }, { x: (hall.x0 + hall.x1) / 2, z: hall.z1 + 1, r: 1.6 });
  for (let x = site.x0; x <= site.x1; x += 1.5) for (let z = site.z0; z <= site.z1; z += 1.5) bare.push({ x, z, r: 1.1 });
  const isFree = (x: number, z: number, r: number) => place.isLawn(plan, x, z, r) && bare.every((d) => Math.hypot(d.x - x, d.z - z) > d.r + r);
  const hides = (x: number, z: number, hero: Hero): boolean => {
    for (let along = 1; along < hero.height * 1.12; along += 0.8) {
      for (const side of [-0.7, 0, 0.7]) {
        if (plan.isIndoor(x - VIEW_X * along + VIEW_Z * side * hero.r, z - VIEW_Z * along - VIEW_X * side * hero.r)) return true;
      }
    }
    return false;
  };

  const focus = { x: (hall.x0 + hall.x1) / 2, z: hall.z1 + 4 };
  const trees: Disc[] = [];
  let pond: Disc | null = null;
  for (const hero of HEROES) {
    let best: { readonly x: number; readonly z: number; readonly score: number } | undefined;
    const aim: { readonly x: number; readonly z: number } = hero.asset === "willow" && pond ? pond : focus;
    for (let x = garden.x0 + hero.r; x < garden.x1 - hero.r; x += 0.7) {
      for (let z = garden.z0 + hero.r * 0.7; z < garden.z1 - hero.r * 0.7; z += 0.7) {
        const nearest = trees.reduce((least, d) => Math.min(least, Math.hypot(d.x - x, d.z - z) - d.r), 9);
        const score: number = -Math.hypot((x - aim.x) * 0.75, z - aim.z) + Math.min(hero.asset === "willow" ? 0.4 : 5.5, nearest) * 2.6 + rnd() * 2.4;
        if (best && score <= best.score) continue;
        if (isFree(x, z, hero.r * 0.82) && !hides(x, z, hero)) best = { x, z, score };
      }
    }
    if (!best) continue;
    const { x, z } = best;
    if (hero.asset === "pond") {
      pond = { x, z, r: hero.r };
      surfaces.disc(x, z, POND.halfLength, POND.halfWidth, GROUND_Y + 0.03, "water", THEME.water, 0.09, 0.8);
      for (let k = 0; k < 20; k += 1) {
        const a = (k / 20) * Math.PI * 2 + rnd() * 0.12;
        const wobble = 1.04 + 0.09 * (Math.sin(a * 2 + 0.8) * 0.6 + Math.sin(a * 3 + 1.84) * 0.4);
        const px = x + Math.cos(a) * POND.halfLength * wobble;
        const pz = z + Math.sin(a) * POND.halfWidth * wobble;
        if (k % 5 === 2) put("reeds", px, pz, a, 0.9);
        else if (k % 7 === 3) put("lavender", px, pz, a, 1.1);
        else put(k % 3 ? "rocks_b" : "rocks_a", px, pz, a * 3, 0.45 + rnd() * 0.32);
      }
      put("lily", x - 1.2, z + 0.4, 0.4, 1.2, { y: GROUND_Y + 0.045 });
      put("lily", x + 1.3, z - 0.7, 2.4, 1, { y: GROUND_Y + 0.045 });
      put("rubber_duck", x + 0.5, z + 0.5, 0.7, 0.95, { y: GROUND_Y - 0.06 });
      put("log_seat", x - 0.6, z + 3.3, 0.15);
      glows.push({ x, z, radius: 5, color: 0x7fd8ff, strength: 0.4 });
    } else {
      put(hero.asset, x, z, rnd() * 0.8 - 0.4, hero.scale);
      shaggy.push({ x, z, r: hero.r * 0.75 });
      if (hero.asset === "grand_oak") {
        glows.push({ x, z, radius: 6.5, color: 0xffb765, strength: 1 });
        put("log_seat", x + 2.6, z + 2.7, 0.7);
        put("mushrooms", x - 1.5, z + 1.3, 0.6, 1.3);
      }
    }
    bare.push({ x, z, r: hero.asset === "pond" ? hero.r : hero.r * 0.55 });
    trees.push({ x, z, r: hero.r });
  }

  let bed = 0;
  for (const wall of plan.outsideWalls()) {
    const n = Math.floor(wall.length / 1.5);
    for (let k = 0; k < n; k += 1) {
      const t = ((k + 0.5) / n - 0.5) * wall.length;
      const x = wall.x - wall.nx * 0.78 + (wall.nz !== 0 ? t : 0);
      const z = wall.z - wall.nz * 0.78 + (wall.nx !== 0 ? t : 0);
      bed += 1;
      if (!place.isLawn(plan, x, z, -0.1) || !bare.every((d) => Math.hypot(d.x - x, d.z - z) > d.r + 0.3)) continue;
      const asset = WALL_BEDS[bed % WALL_BEDS.length]!;
      put(asset, x, z, Math.atan2(wall.nx, wall.nz), asset === "hedge" ? [0.74, 0.8, 0.9] : 1.05);
      bare.push({ x, z, r: 0.5 });
      shaggy.push({ x, z, r: 1 });
    }
  }

  const total = SCATTER.reduce((sum, item) => sum + item.weight, 0);
  for (let i = 0; i < SCATTER_COUNT; i += 1) {
    let roll = rnd() * total;
    const item = SCATTER.find((entry) => (roll -= entry.weight) <= 0) ?? SCATTER[0];
    const anchor = shaggy[Math.floor(rnd() * shaggy.length)];
    const isTucked = anchor !== undefined && rnd() < 0.5;
    const angle = rnd() * Math.PI * 2;
    const x = isTucked ? anchor.x + Math.cos(angle) * (anchor.r + 0.7) : garden.x0 + rnd() * (garden.x1 - garden.x0);
    const z = isTucked ? anchor.z + Math.sin(angle) * (anchor.r + 0.7) : garden.z0 + rnd() * (garden.z1 - garden.z0);
    if (!isFree(x, z, item.r * 0.8)) continue;
    bare.push({ x, z, r: item.r * 0.6 });
    shaggy.push({ x, z, r: item.r * 1.4 });
    put(item.asset, x, z, rnd() * Math.PI * 2, item.min + rnd() * (item.max - item.min));
  }
  return { placements, glows, bare, shaggy, paths: [{ points: trail, width: 1.35 }], site, pond, things };
}
