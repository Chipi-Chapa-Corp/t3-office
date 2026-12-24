import type { RaisedBlock } from "../../world/architecture.ts";
import { SIGNS } from "../../world/houseRow.ts";
import { BLANK, type Finish, type Opening, type Point } from "../../world/masonry.ts";
import type { Stance } from "../../world/plan.ts";
import { signBand } from "../../world/shopfront.ts";
import { Site } from "../../world/site.ts";
import { type Lining, lineWall } from "../lineWall.ts";
import { type Clay, heightOf, radiusAt } from "./clay.ts";
import { GLAZES } from "./glazes.ts";
import { layKiln } from "./kilnWall.ts";
import { DOOR, KILN_AT, SHOP_ROOM, THICK, WINDOW } from "./sizes.ts";
import { MISSING, OLD_POTS } from "./song.ts";

const HOUSE = { half: SHOP_ROOM.halfWidth + 0.36, back: SHOP_ROOM.back - THICK, eaves: 4.15, ridge: 6.9, over: 0.28 } as const;
const OVEN = { sides: 20, foot: 3.9, outline: [[0, 2.5], [1.2, 2.46], [2.2, 2.26], [3.2, 1.86], [4.2, 1.36], [5.1, 0.98], [6, 0.78], [6.7, 0.72], [6.72, 0.9], [7.02, 0.9], [7.04, 0.58]] } as const;
const SHELF = { up: 3.02, out: 0.52, thick: 0.08, apart: 0.62, grown: 1.9 } as const;
const BEAM_STEP = 1.55;
const TILE = { size: 0.215, gap: 0.012, rows: 2 } as const;
const LAMPLIGHT = 0xffd58a;
const [LIMEWASH, SAGE, OAK, DARK, SOOT, TILES, BRICK, FLAGS] = [0xf0e6d4, 0x5f7f6c, 0xb98a5a, 0x5c3f2c, 0x2a2220, 0xa9573b, 0xa8674f, 0xa8927a] as const;
const FRONT: Finish = { kind: "stucco", color: LIMEWASH, plan: BLANK };
const SIDE: Finish = { kind: "brick", color: 0xc9a68b, plan: BLANK };
const INDOORS: Lining = {
  dado: { kind: "planks", color: 0x6f8f7c, plan: [2.05, 4, 0, 0] },
  wall: { kind: "inside", color: 0xf1e8d8, plan: [0, 2.05, 0, 0] },
  wood: OAK,
  thick: THICK,
};

function raiseIndoors(site: Site): void {
  const { stone } = site;
  const { halfWidth: w, back, front, height: high } = SHOP_ROOM;
  const mirrored = ({ x, ...opening }: Opening): Opening => ({ ...opening, x: -x });
  const line = (x: number, z: number, turn: number, reach: number, openings: readonly Opening[]) => lineWall(site, { x, z, turn, reach, low: 0, high, openings }, INDOORS);
  line(0, front, Math.PI, w, [WINDOW, DOOR].map(mirrored));
  line(0, back, 0, w, []);
  for (const side of [-1, 1]) line(side * w, (front + back) / 2, (-side * Math.PI) / 2, (front - back) / 2, []);
  stone.quad([-w, 0, front], [w, 0, front], [w, 0, back], [-w, 0, back], "tiles", FLAGS, [2.05, 1.85, 1, 0]);
  stone.quad([-w, high, front], [w, high, front], [w, high, back], [-w, high, back], "inside", LIMEWASH, BLANK);
  for (let z = front - BEAM_STEP / 2; z > back; z -= BEAM_STEP) stone.box(0, high - 0.18, z, w * 2, 0.18, 0.14, DARK);
  layKiln(site);
}

function raiseOven({ stone }: Site): void {
  const { sides, foot, outline } = OVEN;
  const [across, , out] = KILN_AT;
  const spot = ([up, radius]: readonly [number, number], side: number): Point => {
    const angle = (side / sides) * Math.PI * 2;
    return [across + Math.sin(angle) * radius, foot + up, out + Math.cos(angle) * radius];
  };
  for (const [i, high] of outline.slice(1).entries()) {
    const low = outline[i]!;
    const color = i > 6 ? SOOT : BRICK;
    for (let side = 0; side < sides; side += 1) stone.quad(spot(low, side), spot(low, side + 1), spot(high, side + 1), spot(high, side), "brick", color, BLANK);
  }
}

function raiseRoof({ stone }: Site): void {
  const { half, back, eaves, ridge, over } = HOUSE;
  const [edge, drop] = [half + over, ((ridge - eaves) / half) * over];
  const [near, far] = [over, back - over];
  for (const side of [-1, 1]) {
    const [low, top]: [Point[], Point[]] = [[[side * edge, eaves - drop, near], [side * edge, eaves - drop, far]], [[0, ridge, near], [0, ridge, far]]];
    const [a, b] = side > 0 ? low : low.toReversed();
    const [c, d] = side > 0 ? top.toReversed() : top;
    stone.quad(a!, b!, c!, d!, "slate", TILES, [1, 1, 0, 0.3]);
    stone.beam([side * edge, eaves - drop - 0.08], [0, ridge - 0.08], 0.16, 0.05, SAGE, near - 0.05);
  }
  stone.quad([-half, eaves, 0], [half, eaves, 0], [0, ridge, 0], [0, ridge, 0], FRONT.kind, FRONT.color, BLANK);
  stone.quad([half, eaves, back], [-half, eaves, back], [0, ridge, back], [0, ridge, back], SIDE.kind, SIDE.color, BLANK);
}

function turnOut({ stone }: Site, x: number, y: number, z: number, pot: Clay, glaze: number): void {
  const [rings, tall] = [12, heightOf(pot) * SHELF.grown];
  const { fired } = GLAZES[glaze]!;
  for (let ring = 0; ring < rings; ring += 1) {
    const [low, high] = [ring, ring + 1].map((step) => radiusAt(pot, step / rings) * SHELF.grown) as [number, number];
    stone.tube(x, y + (ring / rings) * tall, z, tall / rings, low, high, 28, ring < 2 ? BRICK : fired, false);
  }
}

function setShelf(site: Site): void {
  const { up, out, thick, apart } = SHELF;
  const { stone } = site;
  stone.relief(WINDOW.x, up, OLD_POTS.length * apart + 0.3, thick, out, OAK);
  for (const [i, pot] of OLD_POTS.entries()) {
    const x = WINDOW.x + (i - (OLD_POTS.length - 1) / 2) * apart;
    if (i % 2 === 0) stone.relief(x, up - 0.22, 0.07, 0.22, out * 0.7, DARK);
    if (i !== MISSING) turnOut(site, x, up + thick, out / 2, pot, i % GLAZES.length);
  }
}

function raiseFront(site: Site): void {
  const { stone, glass } = site;
  const { half, eaves } = HOUSE;
  const { x, y, w, h } = WINDOW;
  stone.pierced({ x0: -half, x1: half, y0: 0, y1: eaves }, [WINDOW, DOOR], FRONT, { depth: -SHOP_ROOM.front - THICK, color: SAGE });
  const [left, right] = [DOOR.x - DOOR.w / 2, DOOR.x + DOOR.w / 2];
  for (const [from, to] of [[-half, left], [right, half]] as const) stone.relief((from + to) / 2, 0, to - from, y - 0.09, 0.05, SAGE);
  stone.relief(x, y - 0.09, w + 0.16, 0.09, 0.16, OAK);
  for (const opening of [WINDOW, DOOR]) stone.lining(opening, 0.1, 0.06, SAGE);
  for (let bar = 1; bar < 4; bar += 1) stone.box(x - w / 2 + (w * bar) / 4, y, -0.1, 0.06, h, 0.07, SAGE);
  stone.box(x, y + h * 0.7, -0.1, w, 0.06, 0.07, SAGE);
  glass.upright(x - w / 2, x + w / 2, y, y + h, -0.1, { kind: "plain", color: 0xffffff });
  signBand(site, SIGNS.indexOf("POTTERY"), 0, eaves + 0.3, 3.9, 0.72, 0.16, SAGE);
  const attic: Opening = { x: 0, y: eaves + 1.3, w: 0.76, h: 0.86, arch: 0.38 };
  site.glaze(attic, 0.02, { width: 2.8, sill: 0.4, seed: 0.3 }, "cross", SAGE);
  stone.archway(attic, 0.12, 0.08, OAK);
  stone.relief(0, eaves - 0.08, half * 2, 0.16, 0.09, SAGE);
  for (const across of [-1.2, 1.2]) {
    stone.relief(across, eaves + 1.16, 0.05, 0.05, 0.42, DARK);
    stone.box(across, eaves + 1.07, 0.42, 0.24, 0.1, 0.2, SAGE);
    stone.box(across, eaves + 1.045, 0.42, 0.18, 0.03, 0.14, LAMPLIGHT, "lamp");
  }
}

function tileUnderWindow({ stone }: Site): void {
  const { size, gap, rows } = TILE;
  const columns = Math.floor(WINDOW.w / size);
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    const { fired } = GLAZES[(column * 5 + row * 3 + Math.floor(column / 4)) % GLAZES.length]!;
    stone.relief(WINDOW.x + (column - (columns - 1) / 2) * size, 0.02 + row * size, size - gap, size - gap, 0.065, fired);
  }
}

export function raisePottery({ x, y, z, rotY }: Stance): RaisedBlock {
  const site = new Site();
  const { stone, glass, shade } = site;
  const { half, back, eaves, ridge } = HOUSE;
  site.clear(x, z);
  stone.lightAtNight("homely");
  site.stance.stand(x, y, z, rotY);
  raiseIndoors(site);
  raiseFront(site);
  tileUnderWindow(site);
  stone.walls(-half, half, back, 0, 0, eaves, null, SIDE, SIDE);
  raiseRoof(site);
  raiseOven(site);
  setShelf(site);
  for (const side of [-1, 1]) {
    shade.quad([side * half, 0, 0], [side * half, 0, back], [side * half, eaves, back], [side * half, eaves, 0], "plain", 0);
    shade.quad([side * half, eaves, 0], [side * half, eaves, back], [0, ridge, back], [0, ridge, 0], "plain", 0);
  }
  for (const end of [0, back]) shade.quad([-half, DOOR.h, end], [half, DOOR.h, end], [half, eaves, end], [-half, eaves, end], "plain", 0);
  return { x, z, stone: stone.pack(), glass: glass.outline(), shade: shade.outline(), outdoors: [] };
}
