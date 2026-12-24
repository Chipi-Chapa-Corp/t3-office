import { eavesOf, type House, type Side, TOWER } from "./house.ts";
import { BLANK, type Finish, type Opening } from "../masonry.ts";
import { surround } from "./ornaments.ts";
import { DOOR_ZONE, type Site, STOREY } from "../site.ts";
import type { FacadeKind } from "../facadeShader.ts";

const SIDES = 8;
const EIGHTH = Math.PI / 4;
const SPREAD = Math.tan(EIGHTH / 2);
const GOLD = 0xc9a053;
const CORBEL = 0.6;

type Ring = readonly [apothem: number, y: number];
interface Crown {
  readonly kind: FacadeKind;
  readonly color: number;
  readonly rings: readonly Ring[];
}

const CROWNS: readonly Crown[] = [
  { kind: "slate", color: 0x55606f, rings: [[1.72, 0], [1.34, 0.62], [0, 3.7]] },
  { kind: "plain", color: 0x7fa694, rings: [[1.66, 0], [1.6, 0.42], [1.34, 0.95], [0.9, 1.4], [0.46, 1.72], [0.3, 2.05], [0.36, 2.35], [0.22, 2.75], [0, 3.5]] },
  { kind: "slate", color: 0x6b5a55, rings: [[1.74, 0], [1.42, 0.3], [1.3, 1.1], [0.86, 1.9], [0, 2.9]] },
];

function frustum({ stone }: Site, [a, low]: Ring, [b, high]: Ring, finish: Finish): void {
  for (let k = 0; k < SIDES; k += 1) {
    stone.within(0, 0, 0, k * EIGHTH, () => {
      stone.quad([-a * SPREAD, low, a], [a * SPREAD, low, a], [b * SPREAD, high, b], [-b * SPREAD, high, b], finish.kind, finish.color, finish.plan);
    });
  }
}

export function cornerTurret(site: Site, house: House, side: Side): void {
  const { b, finish, glazing, sash, rnd, character } = house;
  const { stone, shade, trim } = site;
  const { inset, apothem } = TOWER;
  const eaves = eavesOf(b);
  const extra = b.roof === "flat" || b.roof === "crown" ? 1.5 : 2.3;
  const crown = CROWNS[Math.floor(character * CROWNS.length)]!;
  const wall: Finish = { ...finish, plan: BLANK };
  const width = apothem * SPREAD * 2;
  const pier = [side * (b.w / 2 - TOWER.reach), (side * b.w) / 2].toSorted((p, q) => p - q) as [number, number];
  const course: Finish = { kind: "plain", color: trim };
  stone.upright(...pier, DOOR_ZONE, DOOR_ZONE + CORBEL, 0, course);
  stone.within((side * b.w) / 2, 0, -TOWER.reach / 2, (side * Math.PI) / 2, () => stone.upright(-TOWER.reach / 2, TOWER.reach / 2, DOOR_ZONE, DOOR_ZONE + CORBEL, 0, course));
  site.within(side * (b.w / 2 - inset), 0, -inset, side * EIGHTH, () => {
    const seen = [-2, -1, 0, 1, 2];
    frustum(site, [inset, DOOR_ZONE], [apothem - 0.1, DOOR_ZONE + CORBEL - 0.16], course);
    frustum(site, [apothem - 0.1, DOOR_ZONE + CORBEL - 0.16], [apothem + 0.08, DOOR_ZONE + CORBEL - 0.12], course);
    frustum(site, [apothem + 0.08, DOOR_ZONE + CORBEL - 0.12], [apothem + 0.08, DOOR_ZONE + CORBEL], course);
    frustum(site, [apothem + 0.08, DOOR_ZONE + CORBEL], [apothem, DOOR_ZONE + CORBEL + 0.03], course);
    for (let floor = 1; floor < b.floors; floor += 1) {
      const y = DOOR_ZONE + (floor - 1) * STOREY;
      const seed = rnd();
      for (const k of seen) {
        const opening: Opening = { x: 0, y: y + 0.66, w: width * 0.62, h: 1.68, arch: floor === b.floors - 1 ? 0.3 : 0 };
        const isBlind = Math.abs(k) === 2;
        stone.within(0, 0, 0, k * EIGHTH, () => {
          stone.within(0, 0, apothem, 0, () => {
            stone.pierced({ x0: -width / 2, x1: width / 2, y0: floor === 1 ? y + CORBEL : y, y1: y + STOREY }, isBlind ? [] : [opening], wall, { depth: 0.14, color: trim });
            stone.relief(0, y + STOREY - 0.16, width + 0.06, 0.14, 0.07, trim);
            if (isBlind) return;
            site.glaze(opening, -0.14, { width: 3, sill: 0.66, seed }, glazing, sash);
            surround(site, opening, 0.09, 0.05);
            if (floor > 1) stone.relief(0, y + 0.18, width * 0.62, 0.32, 0.04, trim);
            stone.relief(0, opening.y - 0.09, width, 0.09, 0.1, trim);
          });
        });
      }
    }
    const top = eaves + extra;
    for (let k = 0; k < SIDES; k += 1) {
      stone.within(0, 0, 0, k * EIGHTH, () =>
        stone.within(0, 0, apothem, 0, () => {
          const eye: Opening = { x: 0, y: top - 1.16, w: 0.56, h: 0.72, arch: 0.28 };
          stone.pierced({ x0: -width / 2, x1: width / 2, y0: eaves, y1: top }, [eye], wall, { depth: 0.1, color: trim });
          site.glaze(eye, -0.1, { width: 2.6, sill: 0.9, seed: rnd() }, "single", sash);
          surround(site, eye, 0.08, 0.05);
          stone.relief(0, top - 0.24, width + 0.1, 0.14, 0.12, trim);
          stone.relief(0, top - 0.1, width + 0.24, 0.12, 0.26, trim);
        }),
      );
    }
    const roof = crown.rings.map(([a, y]): Ring => [a, top + y]);
    for (let i = 1; i < roof.length; i += 1) frustum(site, roof[i - 1]!, roof[i]!, { kind: crown.kind, color: crown.color });
    const peak = roof.at(-1)![1];
    stone.tube(0, peak - 0.16, 0, 0.16, 0.05, 0.14, 8, GOLD);
    stone.tube(0, peak, 0, 0.16, 0.14, 0.05, 8, GOLD);
    stone.tube(0, peak + 0.16, 0, 0.9, 0.025, 0.012, 4, GOLD);
    shade.box(0, DOOR_ZONE, 0, apothem * 1.8, top - DOOR_ZONE, apothem * 1.8, 0);
    shade.tube(0, top, 0, peak - top, apothem * 1.15, 0.02, 8, 0, false);
  });
}
