import { HOUSE_DEPTH } from "./houseRow.ts";
import { BLOCK_Y, FRONT, GROUND_Y, WALK_WIDTH } from "./levels.ts";
import type { Quad } from "./plan.ts";
import { isInShopsWay } from "./shopPlan.ts";
import { THEME } from "./theme.ts";
import type { TownPlan } from "./townPlan.ts";

const CORNER = HOUSE_DEPTH + 0.1;
const STANDS = 2.7;
const PANEL = 3.1;
const PLAYGROUND = 14;
const MURAL = { kind: "mural", style: "deco", seed: 7, wall: "stucco", color: 0x8d8a84, roof: "flat", sign: -1, address: null, d: 0.3, floors: 1 } as const;

export function laySkateQuarter(town: TownPlan, park: Quad): void {
  const { wo, ni, si, squareWest, westStreetEast, westStreetWest } = town.lines;
  const { surfaces } = town;
  const front = squareWest - 0.5;
  town.block({ x0: westStreetWest - 40, x1: squareWest, z0: ni + WALK_WIDTH, z1: si - WALK_WIDTH });
  const [north, south] = [ni + FRONT, si - FRONT];
  town.row([front, north], [westStreetEast, north], ["loft:BICYCLES", "painted:PHARMACY", "canal"]);
  town.row([westStreetEast, south], [front, south], ["terrace", "timber:ANTIQUES", "loft:BOOKS"]);
  town.row([front, south - CORNER], [front, north + CORNER], ["loft", "cellar", "deco:PIZZA", "loft:ARCADE", "loft:TOYS"]);
  const east = town.row([westStreetEast, north + CORNER], [westStreetEast, south - CORNER], ["terrace", "gap", "painted", "canal", "timber", "gap"]);
  const west = town.row([westStreetWest, south - CORNER], [westStreetWest, north + CORNER], ["painted", "terrace", "gap", "timber", "canal", "terrace", "gap"]);
  town.row([westStreetWest, north], [westStreetWest - 22, north], ["loft", "gap", "terrace"]);
  town.row([westStreetWest - 22, south], [westStreetWest, south], ["terrace", "gap", "loft"]);

  town.courtyard({ x0: westStreetEast + CORNER + 1, x1: front - CORNER - 1, z0: north + CORNER + 1.2, z1: south - CORNER - 1.2 }, 6);

  const middle = (westStreetEast + westStreetWest) / 2;
  town.lane([[middle, ni + WALK_WIDTH], [middle, si - WALK_WIDTH]], 3.6);
  town.furnish(east, 0.8, ["lamp", "planter", "lamp", "bench"]);
  town.furnish(west, 1.1, ["street_tree", "bench", "street_tree", "planter"]);
  for (let i = 0, z = north + 9; z < south - 6; i += 1, z += 7.3) town.overhead(i % 3 === 1 ? "laundry" : "string_lights", [westStreetWest, z], [westStreetEast, z]);

  const grove: Quad = { x0: squareWest, x1: wo - WALK_WIDTH, z0: ni + WALK_WIDTH, z1: park.z0 - 1.2 };
  const play: Quad = { x0: squareWest, x1: wo - WALK_WIDTH, z0: Math.min(park.z1 + STANDS, si - WALK_WIDTH), z1: si - WALK_WIDTH };
  const apron: Quad = { ...grove, z0: grove.z1, z1: play.z0 };
  town.paved.push(apron);
  surfaces.rect(apron, BLOCK_Y, "pavers", THEME.stone);
  layGrove(town, grove);
  laySkatepark(town, park, play.z0 - park.z1 >= STANDS);
  if (play.z1 - play.z0 > PLAYGROUND) layPlayground(town, play);
}

function layGrove(town: TownPlan, grove: Quad): void {
  const x = grove.x0 + 9.4;
  const z = (grove.z0 + grove.z1) / 2;
  town.put("bandstand", x, z, 0, 0.92);
  town.glows.push({ x, z, radius: 6, color: THEME.lamplight, strength: 1 });
  const walk = [[grove.x1, grove.z0 + 1.2], [grove.x1 - 6, z + 0.6], [x + 3.4, z + 0.8], [grove.x0 + 1, grove.z1]] as const;
  town.path(walk.slice(0, 3), 1.6);
  town.path([[x - 2.6, z + 1.6], walk[3]], 1.6);
  for (const [i, dx] of [2.4, 7.4, 12.4, 17.4, 22.4].entries()) town.put(i % 2 ? "maple" : "oak_a", grove.x0 + dx, grove.z0 + 1.7 + (i % 2) * 0.5, i * 1.7, 0.86);
  town.put("bench", grove.x1 - 5, z - 1.4, -0.4);
  town.put("bench", x + 5.4, z + 2.6, Math.PI + 0.1);
  town.lamp(grove.x1 - 8.2, z + 2.2);
}

function laySkatepark(town: TownPlan, park: Quad, hasStands: boolean): void {
  const { surfaces } = town;
  const x = (park.x0 + park.x1) / 2;
  surfaces.rect({ x0: park.x0 - 0.38, x1: park.x1 + 0.38, z0: park.z0 - 0.12, z1: park.z1 + 0.12 }, GROUND_Y + 0.066, "skate", 0xb7b1a6);
  town.buildings.push({ ...MURAL, x: x - 1, z: park.z0 - 0.62, rotY: 0, w: park.x1 - park.x0 - 5 });
  for (let z = park.z0 + 1.6; z < park.z1; z += PANEL) {
    const isAtDoor = [-PANEL / 2, 0, PANEL / 2].some((along) => isInShopsWay(town.entrances, park.x0 - 0.9, z + along));
    if (!isAtDoor) town.put("chain_fence", park.x0 - 0.9, z, Math.PI / 2);
  }
  town.plant(park.x1 + 0.98, park.z0 + 11.8, Math.PI / 2);
  if (!hasStands) return;
  for (const dx of [7.4, -8.6]) town.put("bleacher", x + dx, park.z1 + 0.55, Math.PI);
  for (const dx of [-3.2, 2]) town.plant(x + dx, park.z1 + 0.8, 0);
}

function layPlayground(town: TownPlan, play: Quad): void {
  const { surfaces } = town;
  const court: Quad = { x0: play.x1 - 9.4, x1: play.x1 - 1, z0: play.z0 + 1, z1: play.z0 + 12 };
  const sand: Quad = { x0: play.x0 + 2, x1: play.x0 + 13, z0: play.z0 + 1.6, z1: play.z0 + 10 };
  surfaces.rect(court, BLOCK_Y, "court", 0xe08a58);
  surfaces.rect(sand, BLOCK_Y - 0.01, "gravel", 0xf0d8a4);
  town.paved.push(court, sand);
  town.put("hoop", (court.x0 + court.x1) / 2, court.z0 + 0.3);
  const swings = { x: sand.x0 + 3, z: sand.z0 + 2.6, turn: 0.2 };
  town.put("swing_set", swings.x, swings.z, swings.turn);
  for (const [side, tint] of [[-0.7, 0xe0574a], [0.7, 0x3e9f9b]] as const) town.put("swing", swings.x + side * Math.cos(swings.turn), swings.z - side * Math.sin(swings.turn), swings.turn, 1, { tint });
  town.put("slide", sand.x0 + 7.6, sand.z0 + 3, -0.5);
  town.put("picnic_table", sand.x1 + 1.9, play.z0 + 5, 0.2);
  town.put("bench", sand.x0 + 4.5, sand.z1 + 0.6, Math.PI);
  town.put("bench", court.x0 - 1.2, (court.z0 + court.z1) / 2, Math.PI / 2);
  for (const [asset, x, z, scale] of [["oak_b", play.x0 + 1, play.z0 + 2, 0.9], ["maple", sand.x1 + 1.6, play.z0 + 1.6, 0.85], ["poplar", play.x0 + 0.8, sand.z1 + 0.4, 0.95], ["birch", sand.x1 + 1.4, sand.z1 + 0.2, 0.9], ["pine_a", play.x0 + 3.4, play.z1 - 0.9, 0.8]] as const) town.put(asset, x, z, x * 1.3, scale);
}
