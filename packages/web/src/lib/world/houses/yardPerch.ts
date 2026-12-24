import type { Building, Quad } from "../plan.ts";
import { seeded } from "../random.ts";
import { blend } from "../sculptor.ts";
import { DOOR_ZONE, type Site } from "../site.ts";
import { chair, drape, IRON, WASHING } from "./ornaments.ts";
import { planYardStair, RAILING, treadsOf } from "./yardStair.ts";

const PLATE = 0.08;
const POST = 0.09;
const STRINGER = { w: 0.2, thick: 0.05 } as const;
const STEP = { thick: 0.04, over: 0.03 } as const;
const GRATING = blend(IRON, 0xffffff, 0.14);
const LAMPLIGHT = 0xffd9a0;
const CUSHION = 0xc4553f;
const CORD = 0xd8d2c4;
const LINE = { up: 1.75, sag: 0.12, out: 0.35, post: 0.06 } as const;
const BULBS = 9;
const TABLE = { h: 0.5, r: 0.24 } as const;

export function raiseYardPerch(site: Site, b: Building): void {
  const { stone, shade } = site;
  const stair = planYardStair(b);
  const side = -stair.side;
  const mirrored = ({ x0, x1, z0, z1 }: Quad): Quad => ({ x0: -x1, x1: -x0, z0: -b.d - z1, z1: -b.d - z0 });
  const [landing, flight] = [mirrored(stair.landing), mirrored(stair.flight)];
  const steps = treadsOf(stair).map(({ top, ...quad }) => ({ ...mirrored(quad), top }));
  const [outer, inner] = side > 0 ? [landing.x1, landing.x0] : [landing.x0, landing.x1];
  const foot = side > 0 ? flight.x0 : flight.x1;
  const [middle, deep] = [(landing.x0 + landing.x1) / 2, landing.z1];
  const rnd = seeded(b.seed + 29);
  const rail = (a: readonly [number, number], c: readonly [number, number]) => stone.quad([a[0], DOOR_ZONE, a[1]], [c[0], DOOR_ZONE, c[1]], [c[0], DOOR_ZONE + RAILING, c[1]], [a[0], DOOR_ZONE + RAILING, a[1]], "rail", IRON);

  stone.box(middle, DOOR_ZONE - PLATE, deep / 2, landing.x1 - landing.x0, PLATE, deep, IRON);
  stone.box(middle, DOOR_ZONE, deep / 2, landing.x1 - landing.x0 - 0.1, 0.012, deep - 0.1, GRATING);
  shade.box(middle, DOOR_ZONE - PLATE, deep / 2, landing.x1 - landing.x0, PLATE, deep, 0);
  rail([landing.x0, deep], [landing.x1, deep]);
  rail([outer, 0], [outer, deep]);
  rail([inner, flight.z1], [inner, deep]);
  for (const [x, z] of [[outer, deep], [inner, deep], [inner, flight.z1]] as const) stone.box(x, z === deep ? 0 : DOOR_ZONE, z, POST, z === deep ? DOOR_ZONE + RAILING + 0.08 : RAILING + 0.08, POST, IRON);
  for (let i = 0; i < BULBS; i += 1) stone.box(landing.x0 + ((i + 0.5) * (landing.x1 - landing.x0)) / BULBS, DOOR_ZONE + RAILING - 0.05 * (2 - (i % 2)), deep + 0.05, 0.05, 0.06, 0.05, LAMPLIGHT, "lamp");

  for (const { x0, x1, top } of steps) {
    stone.box((x0 + x1) / 2, top - STEP.thick, flight.z1 / 2, x1 - x0 + STEP.over, STEP.thick, flight.z1 - 0.04, GRATING);
    stone.box((x0 + x1) / 2, top, flight.z1, 0.022, RAILING, 0.022, IRON);
  }
  const [low, high] = [[foot, 0], [inner, DOOR_ZONE - stair.riser]] as const;
  const [a, c] = side > 0 ? [low, high] : [high, low];
  for (const z of [0.05, flight.z1]) stone.beam([...a], [...c], STRINGER.w, STRINGER.thick, IRON, z);
  const over = ([x, y]: readonly [number, number]): [number, number] => [x, y + stair.riser + RAILING];
  stone.beam(over(a), over(c), 0.06, 0.05, IRON, flight.z1);
  stone.box(foot, 0, flight.z1, POST, stair.riser + RAILING + 0.1, POST, IRON);
  shade.quad([a[0], a[1], flight.z1], [c[0], c[1], flight.z1], [c[0], c[1], 0], [a[0], a[1], 0], "plain", 0);

  stone.box(middle, DOOR_ZONE - PLATE - 0.09, deep / 2, 0.24, 0.09, 0.24, LAMPLIGHT, "lamp");
  site.hang("wall_lantern", outer - side * 1.75, DOOR_ZONE + 1.85, 0);
  site.within(outer - side * 0.12, 0, deep - 0.46, (-side * Math.PI) / 2, () => chair(site, 0, DOOR_ZONE, CUSHION));
  const table = { x: outer - side * 1, z: deep - 0.42 };
  stone.tube(table.x, DOOR_ZONE, table.z, TABLE.h, 0.03, 0.03, 6, IRON, false);
  stone.tube(table.x, DOOR_ZONE + TABLE.h, table.z, 0.03, TABLE.r, TABLE.r, 12, 0xe9dfca);
  stone.tube(table.x + 0.07, DOOR_ZONE + TABLE.h + 0.03, table.z, 0.09, 0.03, 0.04, 8, 0x2b7276);
  site.hang("small_plant", outer - side * 0.28, DOOR_ZONE, 0.28);
  site.hang("small_plant", inner + side * 0.24, DOOR_ZONE, deep - 0.24, 0.8, 1.3);
  site.hang("window_box_red", middle, DOOR_ZONE + 0.66, deep + 0.04, [0.9, 1, 1]);
  for (const [i, { x0, x1, top }] of steps.entries()) if (i === 3 || i === 7) site.hang("small_plant", (x0 + x1) / 2, top, 0.16, 0.55, i);

  hangLaundry(site, { from: inner, to: foot, z: deep + LINE.out }, rnd);
}

function hangLaundry({ stone }: Site, { from, to, z }: { readonly from: number; readonly to: number; readonly z: number }, rnd: () => number): void {
  const y = DOOR_ZONE + LINE.up;
  const [x0, x1] = [Math.min(from, to), Math.max(from, to)];
  stone.box(to, 0, z, LINE.post, y + 0.12, LINE.post, IRON);
  stone.box(from, DOOR_ZONE, z - LINE.out, LINE.post, LINE.up + 0.12, LINE.post, IRON);
  for (const x of [from, to]) stone.box(x, y, z - LINE.out / 2, 0.05, 0.05, LINE.out + 0.1, IRON);
  const heightAt = (x: number) => y - LINE.sag * (1 - ((2 * (x - x0)) / (x1 - x0) - 1) ** 2);
  const spans = 8;
  for (let i = 0; i < spans; i += 1) {
    const [a, c] = [x0 + ((x1 - x0) * i) / spans, x0 + ((x1 - x0) * (i + 1)) / spans];
    stone.beam([a, heightAt(a)], [c, heightAt(c)], 0.018, 0.018, CORD, z);
  }
  for (let x = x0 + 0.3; ; ) {
    const [w, h] = [0.34 + rnd() * 0.5, 0.45 + rnd() * 0.45];
    if (x + w > x1 - 0.2) return;
    drape(stone, x, heightAt(x + w / 2), z + 0.01, w, h, WASHING[Math.floor(rnd() * WASHING.length)]!);
    x += w + 0.08 + rnd() * 0.25;
  }
}
