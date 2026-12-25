import { BLOCK_Y } from "../levels.ts";
import type { Building, Placement, Quad } from "../plan.ts";
import { blend } from "../sculptor.ts";
import { DOOR_ZONE, Site } from "../site.ts";
import { IRON } from "./ornaments.ts";
import { type Barrier, GRATE, IRON_TREAD, planYardStair, RAILING, treadsOf } from "./yardStair.ts";

const PLATE = 0.08;
const POST = 0.09;
const STRINGER = { w: 0.2, thick: 0.05 } as const;
const GRATING = blend(IRON, 0xffffff, 0.06);
const LAMPLIGHT = 0xffd9a0;
const CORD = 0xd8d2c4;
const LINE = { up: 1.75, sag: 0.12, out: 0.35, post: 0.06 } as const;
const SPANS = 8;
const WASHED = [["yard_washed_towel", 0.6], ["yard_washed_trousers", 0.52], ["yard_washed_shirt", 0.86], ["yard_washed_socks", 0.5]] as const;
const FURNITURE = [
  { asset: "yard_chair", aside: 0.42, off: 0.46, turn: -1.15, half: 0.24, h: 0.86 },
  { asset: "yard_table", aside: 1.02, off: 0.26, turn: 0.3, half: 0.27, h: 0.72 },
  { asset: "yard_wash_basket", aside: 1.72, off: 0.3, turn: 0.2, half: 0.24, h: 0.32 },
] as const;

interface Perch {
  readonly side: number;
  readonly landing: Quad;
  readonly flight: Quad;
  readonly steps: readonly (Quad & { readonly top: number })[];
  readonly riser: number;
  readonly outer: number;
  readonly inner: number;
  readonly foot: number;
  readonly middle: number;
  readonly deep: number;
}

function frameOf(b: Building): Perch {
  const stair = planYardStair(b);
  const side = -stair.side;
  const mirrored = ({ x0, x1, z0, z1 }: Quad): Quad => ({ x0: -x1, x1: -x0, z0: -b.d - z1, z1: -b.d - z0 });
  const [landing, flight] = [mirrored(stair.landing), mirrored(stair.flight)];
  const [outer, inner] = side > 0 ? [landing.x1, landing.x0] : [landing.x0, landing.x1];
  return { side, landing, flight, steps: treadsOf(stair).map(({ top, ...quad }) => ({ ...mirrored(quad), top })), riser: stair.riser, outer, inner, foot: side > 0 ? flight.x0 : flight.x1, middle: (landing.x0 + landing.x1) / 2, deep: landing.z1 };
}

const postsOf = ({ outer, inner, deep, flight }: Perch) => [[outer, deep], [inner, deep], [inner, flight.z1]] as const;

function lineOf({ inner, foot, deep }: Perch): { readonly x0: number; readonly x1: number; readonly z: number; heightAt(x: number): number } {
  const [x0, x1] = [Math.min(inner, foot), Math.max(inner, foot)];
  return { x0, x1, z: deep + LINE.out, heightAt: (x) => DOOR_ZONE + LINE.up - LINE.sag * (1 - ((2 * (x - x0)) / (x1 - x0) - 1) ** 2) };
}

export function raiseYardPerch(site: Site, b: Building): void {
  const { stone, shade } = site;
  const perch = frameOf(b);
  const { side, landing, flight, steps, riser, outer, inner, foot, middle, deep } = perch;
  const rail = (a: readonly [number, number], c: readonly [number, number]) => stone.quad([a[0], DOOR_ZONE, a[1]], [c[0], DOOR_ZONE, c[1]], [c[0], DOOR_ZONE + RAILING, c[1]], [a[0], DOOR_ZONE + RAILING, a[1]], "rail", IRON);

  stone.box(middle, DOOR_ZONE - PLATE, deep / 2, landing.x1 - landing.x0, PLATE - 0.03, deep, IRON);
  shade.box(middle, DOOR_ZONE - PLATE, deep / 2, landing.x1 - landing.x0, PLATE, deep, 0);
  rail([landing.x0, deep], [landing.x1, deep]);
  rail([outer, 0], [outer, deep]);
  rail([inner, flight.z1], [inner, deep]);
  for (const [x, z] of postsOf(perch)) stone.box(x, z === deep ? 0 : DOOR_ZONE, z, POST, z === deep ? DOOR_ZONE + RAILING + 0.08 : RAILING + 0.08, POST, IRON);

  for (const { x0, x1, top } of steps) {
    stone.box((x0 + x1) / 2, top - 0.035, flight.z1 / 2, x1 - x0, 0.005, flight.z1 - 0.06, GRATING);
    stone.box((x0 + x1) / 2, top, flight.z1, 0.022, RAILING, 0.022, IRON);
  }
  const [low, high] = [[foot, 0], [inner, DOOR_ZONE - riser]] as const;
  const [a, c] = side > 0 ? [low, high] : [high, low];
  for (const z of [0.05, flight.z1]) stone.beam([...a], [...c], STRINGER.w, STRINGER.thick, IRON, z);
  const over = ([x, y]: readonly [number, number]): [number, number] => [x, y + riser + RAILING];
  stone.beam(over(a), over(c), 0.06, 0.05, IRON, flight.z1);
  stone.box(foot, 0, flight.z1, POST, riser + RAILING + 0.1, POST, IRON);
  shade.quad([a[0], a[1], flight.z1], [c[0], c[1], flight.z1], [c[0], c[1], 0], [a[0], a[1], 0], "plain", 0);

  stone.box(middle, DOOR_ZONE - PLATE - 0.09, deep / 2, 0.24, 0.09, 0.24, LAMPLIGHT, "lamp");
  site.hang("wall_lantern", outer - side * 1.75, DOOR_ZONE + 1.85, 0);
  site.hang("small_plant", outer - side * 0.28, DOOR_ZONE, 0.28);
  site.hang("small_plant", inner + side * 0.24, DOOR_ZONE, deep - 0.24, 0.8, 1.3);
  site.hang("window_box_red", middle, DOOR_ZONE + 0.66, deep + 0.04, [0.9, 1, 1]);
  for (const [i, { x0, x1, top }] of steps.entries()) if (i === 3 || i === 7) site.hang("small_plant", (x0 + x1) / 2, top, 0.16, 0.55, i);

  const { x0, x1, z, heightAt } = lineOf(perch);
  const y = DOOR_ZONE + LINE.up;
  stone.box(foot, 0, z, LINE.post, y + 0.12, LINE.post, IRON);
  stone.box(inner, DOOR_ZONE, deep, LINE.post, LINE.up + 0.12, LINE.post, IRON);
  for (const x of [inner, foot]) stone.box(x, y, z - LINE.out / 2, 0.05, 0.05, LINE.out + 0.1, IRON);
  for (let i = 0; i < SPANS; i += 1) {
    const [from, to] = [x0 + ((x1 - x0) * i) / SPANS, x0 + ((x1 - x0) * (i + 1)) / SPANS];
    stone.beam([from, heightAt(from)], [to, heightAt(to)], 0.012, 0.012, CORD, z);
  }
}

export function furnishYardPerch(b: Building): readonly Placement[] {
  const site = new Site();
  const perch = frameOf(b);
  const { side, flight, steps, riser, outer, inner, foot, middle, deep } = perch;
  site.clear(b.x, b.z);
  site.open(b, BLOCK_Y);
  site.within(0, 0, -b.d, Math.PI, () => {
    site.hang("yard_landing", middle, DOOR_ZONE + 0.006, 0, [Math.abs(outer - inner) / GRATE.w, 1, deep / GRATE.d]);
    for (const { x0, x1, top } of steps) site.hang("yard_tread", (x0 + x1) / 2, top, 0, [(x1 - x0) / IRON_TREAD.w, 1, flight.z1 / IRON_TREAD.d]);
    for (const [x, z] of postsOf(perch)) site.hang("yard_finial", x, DOOR_ZONE + RAILING + 0.08, z);
    site.hang("yard_finial", foot, riser + RAILING + 0.1, flight.z1);
    for (const { asset, aside, off, turn } of FURNITURE) site.hang(asset, outer - side * aside, DOOR_ZONE, deep - off, 1, side * turn);
    site.hang("yard_festoon", middle, DOOR_ZONE + RAILING + 0.02, deep + 0.06);
    const { x0, x1, z, heightAt } = lineOf(perch);
    const spare = (x1 - x0 - WASHED.reduce((sum, [, w]) => sum + w, 0)) / (WASHED.length + 1);
    let from = x0;
    for (const [asset, w] of WASHED) {
      const x = from + spare + w / 2;
      site.hang(asset, x, heightAt(x), z);
      from = x + w / 2;
    }
  });
  return site.outdoors;
}

export function coverYardPerch(b: Building): readonly Barrier[] {
  const perch = frameOf(b);
  const { side, outer, inner, foot, deep } = perch;
  const stand = (x: number, z: number, half: number, bottom: number, h: number): Barrier => ({ x0: -x - half, x1: half - x, z0: -b.d - z - half, z1: half - b.d - z, bottom, top: bottom + h });
  return [
    ...FURNITURE.map(({ aside, off, half, h }) => stand(outer - side * aside, deep - off, half, DOOR_ZONE, h)),
    ...[outer, inner].map((x) => stand(x, deep, POST / 2, 0, DOOR_ZONE)),
    stand(foot, lineOf(perch).z, LINE.post / 2, 0, DOOR_ZONE + LINE.up),
  ];
}
