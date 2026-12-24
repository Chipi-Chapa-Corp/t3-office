import { BIKE_RACK } from "./bikeRack.ts";
import { GROUND_Y } from "./cityPlan.ts";
import { layParkEasterEggs } from "./easterEggPlan.ts";
import { type Garden, Gardener, ON_PAVING, PAVED_Y } from "./gardener.ts";
import { lineAvenues, MEADOW_ISLANDS, plantBed, plantGroves, POND_BANK, POND_BED, TERRACE_BED } from "./gardenPlanting.ts";
import type { OfficePlan } from "./officePlan.ts";
import { layPark, type ParkLayout, POND } from "./parkLayout.ts";
import type { Place } from "./place.ts";
import { type Disc, type GroundPainter, type Quad, SHRUBS } from "./plan.ts";
import { seeded } from "./random.ts";
import { THEME } from "./theme.ts";
import { ROPE_SPAN } from "./townProps.ts";

const GOLDEN_ANGLE = 2.4;
const MEADOW_ISLAND = { gap: 13, r: 1.6, plants: 18, grasses: 6 } as const;
const PATIO_POST = 1;
const START_LINE = 1.5;
const START_LANES = [0.55, 1.35] as const;
const CANOPY_ROOM = 5;
const ROOM_FOR_PLANTERS = 3.1;
const DECK = 1.25;
const COURT_ROPE_Y = GROUND_Y - 2.12;
const PARASOLS = [0xf3e6cf, 0xd98663, 0x9fb79a] as const;
const CANVAS = [0xd98663, 0x7f9fb0] as const;
const HIVES = [0xf0c95f, 0xf3e6cf, 0x9cc3cf] as const;
const BIRD_HOUSES = [0xd98663, 0x7f9fb0, 0xf0c95f, 0x9fb79a] as const;

function furnishSite(gardener: Gardener, { patio, hall }: OfficePlan, site: Quad, surfaces: GroundPainter): void {
  surfaces.rect(site, GROUND_Y + 0.02, "soil", THEME.soil);
  surfaces.rect(patio, -0.01, "deck", THEME.oak, 0.34);
  surfaces.rect({ x0: hall.x1, x1: patio.x0, z0: patio.z0 + PATIO_POST, z1: patio.z1 - PATIO_POST }, -0.01, "deck", THEME.oak, 0.34);
  gardener.put("blueprint_table", patio.x1 + 5.2, patio.z1 - 1.1, 0.3 - Math.PI / 2, 0.95);
  for (let z = patio.z0 + 0.3; z < patio.z1; z += 2.1) gardener.put("site_frame", patio.x1 + 2.2, z + 0.8, Math.PI / 2, [0.62, 1, 1]);
  gardener.put("site_frame", patio.x0 + 2.2, patio.z0 - 1.3, 0, 1);
  gardener.put("site_frame", patio.x0 + 5.6, patio.z0 - 1.3, 0, 1);
  gardener.put("scaffold", patio.x1 + 3.4, patio.z0 + 0.5, Math.PI / 2);
  gardener.put("site_supplies", patio.x1 + 3.4, patio.z1 + 0.7, 0.15);
  gardener.put("crane", patio.x1 + 5.8, patio.z0 - 0.6, -0.55, 0.92);
  for (const [x, z, r] of [[site.x1 + 0.3, site.z1 - 1.4, -1.4], [site.x1 + 0.2, site.z1 - 4, -1.7], [patio.x0 + 2.5, site.z1 + 0.1, 0.1], [patio.x0 + 5, site.z1 + 0.1, -0.12]] as const) gardener.put("barrier", x, z, r);
  gardener.glows.push({ x: (patio.x0 + patio.x1) / 2, z: (patio.z0 + patio.z1) / 2, radius: 5.4, color: THEME.lamplight, strength: 0.95 });
  gardener.fence(site);
}

function furnishEntrance(gardener: Gardener, { hall }: OfficePlan, { gate, forecourt, bicycles }: ParkLayout): void {
  const hallZ = (hall.z0 + hall.z1) / 2;
  gardener.pave(forecourt, "herringbone", THEME.brick);
  gardener.pave({ x0: gate - 0.1, x1: hall.x0 - 0.1, z0: hallZ - 1.7, z1: hallZ + 1.7 }, "herringbone", THEME.brick);
  gardener.pave(bicycles, "herringbone", THEME.brick);
  const rackX = bicycles.x1 - 1;
  for (const z of [bicycles.z0 - 0.35, bicycles.z0 + 2.55]) {
    gardener.put("bike_rack", rackX, z, Math.PI / 2, 1, ON_PAVING);
    for (const [i, slot] of BIKE_RACK.slots.entries()) {
      gardener.things.push({ id: `bicycle:entrance-${gardener.things.length + 1}`, x: rackX, ...ON_PAVING, z: z - slot, rotY: i === 1 ? -Math.PI / 2 : Math.PI / 2 });
    }
  }
  gardener.put("office_sign", gate + 0.9, hallZ - 3.6, -Math.PI / 2 + 0.2, 0.9);
  gardener.keep(gate + 0.9, hallZ - 3.6, 1.7);
  gardener.stand("bench", forecourt.x1 - 0.55, hallZ - 3.36, -Math.PI / 2, ON_PAVING);
  for (const [i, lane] of START_LANES.entries()) gardener.things.push({ id: `office_chair:hall-${i + 1}`, x: hall.x0 + START_LINE, y: 0, z: hall.z1 - lane, rotY: Math.PI / 2 });
  gardener.things.push({ id: "umbrella:entrance", x: forecourt.x1 - 0.9, y: PAVED_Y, z: hallZ - 3.36, rotY: 0.06 });
  for (const side of [-1, 1]) {
    gardener.put("topiary", hall.x0 - 0.9, hallZ + side * 1.95, 0, 1, ON_PAVING);
    gardener.stand("lamp", forecourt.x0 + 0.5, hallZ + side * 2.2, 0, ON_PAVING);
  }
}

function furnishTerrace(gardener: Gardener, plan: OfficePlan, { terrace }: ParkLayout): void {
  const { x0, x1, z0, z1 } = terrace;
  gardener.pave(terrace, "deck", THEME.oak);
  const [middle, tableZ] = [(x0 + x1) / 2, (z0 + z1) / 2 - 0.4];
  const tables = plan.southDoor === null ? [-3, 0, 3] : [-3, 3];
  for (const [i, dx] of tables.entries()) {
    gardener.stand("picnic_table", middle + dx, tableZ, dx * 0.03, ON_PAVING);
    gardener.put("parasol", middle + dx, tableZ, dx, 1, { ...ON_PAVING, tint: PARASOLS[i % PARASOLS.length]! });
    gardener.glows.push({ x: middle + dx, z: tableZ, radius: 2.6, color: THEME.lamplight, strength: 0.9 });
  }
  if (z1 - z0 > ROOM_FOR_PLANTERS) for (const side of [-1, 1]) {
    const planterX = middle + side * 3;
    gardener.put("planter", planterX, z1 - 0.55, 0, 1, ON_PAVING);
    for (const dx of [-0.6, 0.6]) gardener.put("bush_a", planterX + dx, z1 - 0.55, dx * 3, 0.62, { y: PAVED_Y + 0.4 });
    gardener.stand("lamp", middle + side * 1.35, z1 - 0.5, 0, ON_PAVING);
  }
}

function wrapTerrace(gardener: Gardener, { x0, x1, z0, z1 }: Quad): void {
  const middle = (x0 + x1) / 2;
  gardener.bed([x0 - 1.4, z1], [middle - 1.1, z1], TERRACE_BED, 0, 1.4);
  gardener.bed([middle + 1.1, z1], [x1 + 1.4, z1], TERRACE_BED, 1, 1.4);
  gardener.bed([x0, z0 + 2.2], [x0, z1], TERRACE_BED, 1, 1.4);
  gardener.bed([x1, z1], [x1, z0 + 2.2], TERRACE_BED, 0, 1.4);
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
  for (const a of [-2.3, -0.85]) gardener.stand("lantern", x + Math.cos(a) * POND.halfLength * 1.5, z + Math.sin(a) * POND.halfWidth * 1.5, a);
  for (const { asset, reach, step } of POND_BANK) {
    const count = Math.floor((Math.PI * POND.halfLength * reach) / step);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.PI * (1 + (i + 0.5) / count);
      gardener.bloom(asset, x + Math.cos(angle) * POND.halfLength * reach, z + Math.sin(angle) * POND.halfWidth * reach, 0.95);
    }
  }
  gardener.keep(x, z, r);
  for (const { asset, at, out, scale } of plantBed(Math.PI * 2 * r, POND_BED, 0, 3.4)) {
    const angle = at / r;
    if (Math.sin(angle) < 0.1 || !SHRUBS.has(asset)) gardener.bloom(asset, x + Math.cos(angle) * (r + out), z + Math.sin(angle) * (r + out), scale);
  }
  const toWater = Math.atan2(x - shore.x, z - shore.z);
  const beside = toWater + 1.35;
  gardener.stand("duck_feed", shore.x + Math.sin(beside) * 1.5, shore.z + Math.cos(beside) * 1.5, beside + Math.PI);
  for (const turn of [-0.92, 0.92]) gardener.stand("bench", shore.x - Math.sin(toWater + turn) * 1.15, shore.z - Math.cos(toWater + turn) * 1.15, toWater + turn * 0.5);
}

function growVegetables(gardener: Gardener, { bicycles, westWalk, southWalk }: ParkLayout): void {
  const x = westWalk + 2;
  const slots = [0, 3, 6, 9].map((along) => bicycles.z1 + 2.2 + along).filter((z) => z < southWalk && gardener.isFree(x, z, 0.9));
  const beds = slots.slice(0, Math.max(1, slots.length - 1));
  for (const z of beds) gardener.stand("vegetable_bed", x, z, Math.PI / 2);
  for (const z of beds.slice(0, 1)) gardener.things.push({ id: "watering_can:park-1", x: x - 0.1, y: GROUND_Y, z: z - 1.5, rotY: 0.6 });
  for (const z of slots.slice(beds.length)) {
    gardener.stand("compost_bin", x + 0.6, z - 0.7, -Math.PI / 2);
    gardener.stand("tool_rack", x + 0.9, z + 1.1, -Math.PI / 2);
    gardener.stand("wheelbarrow", x - 0.3, z + 0.7, 2.5);
  }
}

function furnishReadingCorner(gardener: Gardener, { x, z, r }: Disc): void {
  gardener.stand("bird_bath", x, z);
  for (const [i, side] of [-1, 1].entries()) gardener.stand("deck_chair", x + side * 1.35, z + 1.45, Math.PI - side * 0.35, { tint: CANVAS[i]! });
  gardener.stand("book_box", x, z + 2.3, Math.PI);
  for (const side of [-1, 1]) gardener.stand("lantern", x + side * 0.62, z + 1.75, side);
  gardener.stand("lamp", x + 2.35, z + 0.6);
  for (let i = -2; i <= 2; i += 1) {
    const angle = Math.PI / 2 + i * 0.42;
    gardener.bloom("hedge", x + Math.cos(angle) * (r + 0.75), z + Math.sin(angle) * (r + 0.75), [0.8, 0.85, 0.9], Math.PI / 2 - angle);
  }
}

function playBoules(gardener: Gardener, { x0, x1, z0, z1 }: Quad, surfaces: GroundPainter): void {
  surfaces.rect({ x0: x0 - 0.12, x1: x1 + 0.12, z0: z0 - 0.12, z1: z1 + 0.12 }, PAVED_Y - 0.012, "flat", THEME.oak, 0.1);
  gardener.pave({ x0, x1, z0, z1 }, "gravel", THEME.gravel);
  gardener.stand("boule_rack", (x0 + x1) / 2, z0 - 0.6);
  gardener.stand("bench", x1 + 0.9, (z0 + z1) / 2, -Math.PI / 2);
  for (const x of [x0 - 0.3, x1 + 0.3]) {
    for (const z of [z0, z1]) gardener.stand("light_pole", x, z);
    gardener.put("string_lights", x, (z0 + z1) / 2, Math.PI / 2, [(z1 - z0) / ROPE_SPAN, 1, 1], { y: COURT_ROPE_Y, isShadowless: true });
  }
  for (const share of [0.2, 0.5, 0.8]) gardener.glows.push({ x: (x0 + x1) / 2, z: z0 + (z1 - z0) * share, radius: 2.8, color: THEME.lamplight, strength: 0.7 });
}

function seatPeople(gardener: Gardener, park: ParkLayout): void {
  const { lookout, lawn, shore, crossing, forecourt, southWalk, walks, site, orchard, glade } = park;
  const [lawnX, lawnZ] = [(lawn.x0 + lawn.x1) / 2, (lawn.z0 + lawn.z1) / 2];
  const hasSteps = lawn.x1 - lawn.x0 > 13 && lawn.z1 - lawn.z0 > 11;
  if (hasSteps) {
    const [x, z, turn] = [lawn.x0 + 4.2, lawn.z0 + 3.4, 0.25];
    gardener.stand("sitting_steps", x, z, turn);
    for (const side of [-1, 1]) gardener.stand("lantern", x + side * 2.9 * Math.cos(turn), z - side * 2.9 * Math.sin(turn), turn);
  }
  const blanket = { x: lawnX - 1.6, z: lawnZ + (hasSteps ? 1.8 : -0.4) };
  gardener.stand("picnic_blanket", blanket.x, blanket.z, 0.12);
  gardener.bare.push({ x0: blanket.x - 1.05, x1: blanket.x + 1.05, z0: blanket.z - 0.9, z1: blanket.z + 0.9 });
  gardener.stand("hammock", lawnX + 2.6, lawnZ + 1, -0.7);
  gardener.put("hammock_sling", lawnX + 2.6, lawnZ + 1, -0.7);
  for (const [x, z] of [[blanket.x - 1.3, blanket.z - 0.6], [lawnX + 3.7, lawnZ + 0.6], [lookout.x + 2, lookout.z + 0.5], [orchard[0] + 3.9, orchard[1] + 2.9]] as const) gardener.stand("lantern", x, z, x);
  gardener.stand("litter_bin", forecourt.x0 + 1.3, forecourt.z0 + 0.5, 0, ON_PAVING);
  gardener.stand("litter_bin", lookout.x - 1.5, lookout.z + 1.4);
  if (shore) gardener.stand("litter_bin", shore.x - 1.5, shore.z + 1.5);
  gardener.stand("bench", crossing.x, southWalk + 1.05, Math.PI);
  gardener.stand("lamp", crossing.x + 1.4, southWalk + 0.95, Math.PI);
  gardener.stand("bench", lookout.x + 0.9, lookout.z + 0.6, Math.PI);
  gardener.stand("lamp", lookout.x - 0.6, lookout.z - 1.4);
  for (let x = lawn.x0; x < site.x0; x += 11.2) if (gardener.isFree(x, southWalk + 1.45, 0.5)) gardener.stand("bench", x, southWalk + 1.45, Math.PI);
  for (const [i, [x, z]] of ([[lawn.x1 - 0.8, lawn.z0 + 1.2], [glade.x - 4.2, glade.z - 0.6], [orchard[0] - 2.2, orchard[1] + 7], [orchard[0] + 2, orchard[1] - 5]] as const).entries()) {
    if (gardener.isFree(x, z, 0.3)) gardener.stand("bird_house", x, z, 0.5 - i * 0.7, { tint: BIRD_HOUSES[i]! });
  }
  for (const walk of walks) gardener.light(walk);
}

function keepOrchard(gardener: Gardener, { orchard: [x, z] }: ParkLayout): void {
  for (const [i, tint] of HIVES.entries()) gardener.stand("bee_hive", x + 0.6 + i * 1.15, z - 2.7 + (i % 2) * 0.25, 0.12 - i * 0.1, { tint });
  gardener.stand("picnic_table", x + 2.2, z + 2.4, 0.35);
  gardener.stand("log_seat", x + 2.4, z + 7, 1.2);
}

function furnishMooring(gardener: Gardener, { mooring: { x, z, r } }: ParkLayout): void {
  gardener.pave({ x0: x - DECK, x1: x + DECK, z0: z - DECK, z1: z + DECK }, "deck", THEME.oak);
  gardener.put("balloon_mooring", x, z, 0, 1, ON_PAVING);
  gardener.keep(x, z, CANOPY_ROOM);
  gardener.stand("bench", x - 1.2, z + r + 0.7, Math.PI);
  gardener.stand("lamp", x + 1, z + r + 0.6, Math.PI);
}

function sowMeadow(gardener: Gardener, { meadow }: ParkLayout): void {
  let island = 0;
  gardener.scatter(meadow, MEADOW_ISLAND.gap, (x, z) => {
    gardener.shaggy.push({ x, z, r: MEADOW_ISLAND.r * 1.3 });
    const [grass, flower] = MEADOW_ISLANDS[island % MEADOW_ISLANDS.length]!;
    for (let i = 0; i < MEADOW_ISLAND.plants; i += 1) {
      const [angle, r] = [i * GOLDEN_ANGLE + island, MEADOW_ISLAND.r * Math.sqrt((i + 0.5) / MEADOW_ISLAND.plants)];
      gardener.bloom(i < MEADOW_ISLAND.grasses ? grass : flower, x + Math.cos(angle) * r, z + Math.sin(angle) * r * 1.4, 1.15);
    }
    island += 1;
  });
}

export function planGarden(plan: OfficePlan, place: Place, surfaces: GroundPainter): Garden {
  const { garden, walkable } = place.plan;
  const park = layPark(plan, place);
  const gardener = new Gardener(plan, place, surfaces);
  const { walks, pond, shore, glade, lookout, mooring, crossing, boules, site } = park;
  furnishSite(gardener, plan, site, surfaces);
  furnishEntrance(gardener, plan, park);
  furnishTerrace(gardener, plan, park);
  for (const walk of walks) gardener.lay(walk);
  for (const pocket of [glade, lookout, mooring, crossing, ...(shore ? [shore] : [])]) gardener.clear(pocket);
  if (pond && shore) digPond(gardener, pond, shore, surfaces);
  if (boules) playBoules(gardener, boules, surfaces);
  growVegetables(gardener, park);
  furnishReadingCorner(gardener, glade);
  keepOrchard(gardener, park);
  furnishMooring(gardener, park);
  seatPeople(gardener, park);
  layParkEasterEggs(gardener, park);
  for (const { species, spots } of lineAvenues(garden, walkable.x1, park)) for (const [x, z] of spots) gardener.tree(species, x, z);
  for (const { species, spots } of plantGroves(park)) gardener.grove(species, spots);
  gardener.border();
  wrapTerrace(gardener, park.terrace);
  for (const walk of walks) if (!walk.isMown) gardener.fringe(walk);
  sowMeadow(gardener, park);
  const { placements, glows, shaggy, bare, paved, clearings, things } = gardener;
  return { placements, glows, shaggy, bare, paved, clearings, walks, site, mooring, pond, things };
}
