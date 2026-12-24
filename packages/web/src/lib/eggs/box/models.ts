import type { Recipes } from "../../venues/venue.ts";
import { Carver } from "../../world/carver.ts";
import { airy, block, NOTHING, pillar, stating } from "../../underneath/solids.ts";
import * as tools from "./consoleModels.ts";
import * as furniture from "./furniture.ts";
import * as hall from "./hall.ts";
import { CONSOLE, DAIS, DOORWAY, GALLERY, HALL, PANEL } from "./sizes.ts";
import { home, VIEWS, vortex } from "./views.ts";

const FIRST_SEED = 9400;
const [NEAR, FAR] = [-HALL.apothem - 0.3, -HALL.apothem + 0.02];
const RAIL = { from: GALLERY.front, to: GALLERY.front + 0.12, top: GALLERY.height + 1 } as const;
const [INNER, OUTER] = GALLERY.stair;

const DRAWN = {
  strut: hall.strut,
  wall: hall.wall,
  roundels: hall.roundels,
  door_wall: hall.doorWall,
  door_leaf: hall.doorLeaf,
  hall_floor: hall.floor,
  dais: hall.dais,
  dome: hall.dome,
  gallery: hall.gallery,
  hatch: hall.hatch,
  pit: hall.pit,
  lantern: hall.lantern,
  console_body: tools.consoleBody,
  mounts: tools.mounts,
  rotor: tools.rotor,
  valve_wheel: tools.valveWheel,
  pair_lever: tools.pairLever,
  throttle: tools.throttle,
  selector: tools.selector,
  beacon: tools.beacon,
  pip: tools.pip,
  wall_valve: tools.wallValve,
  wall_fuse: tools.wallFuse,
  wall_brake: tools.wallBrake,
  brake_handle: tools.brakeHandle,
  alarm: tools.alarm,
  mallet: tools.mallet,
  hook: tools.hook,
  gadget: tools.gadget,
  puff: tools.puff,
  spark: tools.spark,
  hat_stand: furniture.hatStand,
  wing_chair: furniture.wingChair,
  reading_table: furniture.readingTable,
  bookcase: furniture.bookcase,
  scanner_frame: furniture.scannerFrame,
  counter: furniture.counter,
  view_home: home,
  view_vortex: vortex,
  ...Object.fromEntries(Object.entries(VIEWS).map(([asset, draw]) => [`view_${asset}`, draw])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, value) => [`digit_${value}`, furniture.digit(value)])),
} satisfies Readonly<Record<string, (a: Carver) => void>>;

const CARVED: Recipes = Object.fromEntries(Object.entries(DRAWN).map(([name, draw], i) => [name, () => {
  const a = new Carver(FIRST_SEED + i, 0.3);
  draw(a);
  return a;
}]));

export const MODELS: Recipes = stating(CARVED, {
  ...airy(...Object.keys(DRAWN)),
  wall: [block(-PANEL / 2 - 0.1, PANEL / 2 + 0.1, NEAR, FAR, HALL.wall)],
  door_wall: [-1, 1].map((side) => block(Math.min(side * DOORWAY.half, side * (PANEL / 2 + 0.1)), Math.max(side * DOORWAY.half, side * (PANEL / 2 + 0.1)), NEAR - DOORWAY.deep, FAR, HALL.wall)),
  strut: [block(-0.24, 0.24, -6.8, -5.98, HALL.wall)],
  console_body: [pillar(CONSOLE.rim, DAIS.height + CONSOLE.crown)],
  gallery: [block(-INNER, INNER, RAIL.from, RAIL.to, RAIL.top), ...[-1, 1].map((side) => block(Math.min(side * OUTER, side * GALLERY.half), Math.max(side * OUTER, side * GALLERY.half), RAIL.from, RAIL.to, RAIL.top))],
  hat_stand: [pillar(0.24, 1.8)],
  wing_chair: [block(-0.4, 0.4, -0.32, 0.4, 0.62)],
  reading_table: [pillar(0.22, 0.55)],
  bookcase: [block(-0.58, 0.9, -0.17, 0.17, 1.55)],
  hall_floor: NOTHING,
});
