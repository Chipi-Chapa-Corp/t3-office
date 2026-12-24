import type { Offering } from "../offers/offer.ts";
import type { ThingHint } from "../things/thingHands.ts";
import { BUILDING_LIFT, GROUND_Y } from "./levels.ts";
import { BLANK, type Finish } from "./masonry.ts";
import { type Building, type Footing, type Placement, toLocalSpot, toWorldSpot } from "./plan.ts";
import { type Site, TRIM } from "./site.ts";

const WIDTH = 2.1;
const TERRACE = 3.4;
const RUN = 7;
const STEPS = 25;
const HEIGHT = 4.25;
const TREAD = RUN / STEPS;
const RISE = HEIGHT / STEPS;
const PARAPET = { thick: 0.24, high: 0.95 } as const;
const PAVING = 0xb9ae9c;
const EYE_HEIGHT = 11;
const REACH = 1.3;
const TOWARDS_OFFICE = 0.2;

export const LOOKOUT = { width: WIDTH, terrace: TERRACE, length: TERRACE + RUN } as const;

export interface Scope {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export function climbAt(church: Building, x: number, z: number): number | null {
  const { across, out } = toLocalSpot(church, x, z);
  const beside = across - church.w / 2;
  const climbed = LOOKOUT.length + out;
  if (beside < 0 || beside > WIDTH || out > 0 || climbed <= 0) return null;
  return GROUND_Y + BUILDING_LIFT + Math.min(STEPS, Math.ceil(climbed / TREAD)) * RISE;
}

export function telescopeOn(church: Building): Footing {
  return { ...toWorldSpot(church, church.w / 2 + WIDTH - PARAPET.thick - 0.34, -1.3), rotY: church.rotY + Math.PI / 2 };
}

export function findTelescope(placements: readonly Placement[], x: number, z: number): Placement | undefined {
  return placements.find((prop) => prop.asset === "telescope" && Math.hypot(prop.x - x, prop.z - z) < REACH);
}

export function scopeOf({ x, z, rotY }: Placement): Scope {
  return { x, y: EYE_HEIGHT, z, yaw: rotY + Math.PI + TOWARDS_OFFICE };
}

export function hintToPeer({ x, y, z }: Placement): ThingHint {
  return { at: [x, y + 1.95, z], keys: [["E", "Look through"]] };
}

export function parapetsOf({ w }: Building): readonly { readonly across: readonly [number, number]; readonly out: readonly [number, number] }[] {
  const [near, far] = [w / 2, w / 2 + WIDTH];
  return [
    { across: [far - PARAPET.thick, far], out: [-LOOKOUT.length, 0] },
    { across: [near, far], out: [-PARAPET.thick, 0] },
  ];
}

export function raiseLookout({ stone: m, shade }: Site, { w, color }: Building): void {
  const wall: Finish = { kind: "stone", color, plan: BLANK };
  const { thick, high } = PARAPET;
  const [end, inner, top] = [LOOKOUT.length, WIDTH - thick, HEIGHT + high];
  const slope = [[TERRACE, 0], [end, 0], [end, high], [TERRACE, top]] as const;
  m.within(w / 2, 0, 0, Math.PI / 2, () => {
    m.within(0, 0, 0, -Math.PI / 2, () => m.upright(0, WIDTH, 0, HEIGHT, 0, wall));
    m.upright(0, TERRACE, 0, HEIGHT, WIDTH, wall);
    m.face([[TERRACE, 0, WIDTH], [end, 0, WIDTH], [end, high, WIDTH], [TERRACE, top, WIDTH]], slope, [end, top], wall);
    m.quad([end, 0, inner], [TERRACE, HEIGHT, inner], [TERRACE, top, inner], [end, high, inner], "plain", color);
    m.quad([0, HEIGHT, inner], [TERRACE, HEIGHT, inner], [TERRACE, HEIGHT, 0], [0, HEIGHT, 0], "plain", PAVING);
    for (let k = 1; k <= STEPS; k += 1) {
      const [near, far, y] = [end - (k - 1) * TREAD, end - k * TREAD, k * RISE];
      m.quad([near, y - RISE, inner], [near, y - RISE, 0], [near, y, 0], [near, y, inner], "plain", color);
      m.quad([far, y, inner], [near, y, inner], [near, y, 0], [far, y, 0], "plain", PAVING);
    }
    m.walls(0, thick, 0, WIDTH, HEIGHT, top, wall, wall, wall);
    m.walls(thick, TERRACE, inner, WIDTH, HEIGHT, top, wall, wall, wall);
    m.box(thick / 2, top, WIDTH / 2, thick + 0.12, 0.1, WIDTH + 0.12, TRIM);
    m.box((TERRACE + thick) / 2, top, WIDTH - thick / 2, TERRACE - thick, 0.1, thick + 0.12, TRIM);
    m.beam([TERRACE, top + 0.05], [end, high + 0.05], 0.1, thick + 0.06, TRIM, inner);
    for (const [x, y, tall] of [[TERRACE, HEIGHT, high + 0.3], [end - 0.12, 0, high + 0.3]] as const) m.box(x, y, WIDTH - thick / 2, 0.38, tall, 0.38, TRIM);
    m.box(TERRACE / 2, HEIGHT - 0.14, WIDTH, TERRACE, 0.14, 0.14, TRIM);
    m.within(TERRACE / 2, 0, WIDTH, 0, () => {
      m.upright(-0.5, 0.5, 0, 2, 0.03, { kind: "planks", color: 0x5b3a26 });
      m.lining({ x: 0, y: 0, w: 1, h: 2 }, 0.18, 0.12, TRIM);
    });
    shade.box(TERRACE / 2, 0, WIDTH / 2, TERRACE, HEIGHT - 0.06, WIDTH, 0);
    shade.box(TERRACE / 2, HEIGHT, WIDTH - thick / 2, TERRACE, high, thick, 0);
    shade.face([[TERRACE, 0, WIDTH], [end, 0, WIDTH], [end, high, WIDTH], [TERRACE, top, WIDTH]], slope, [end, top], { kind: "plain", color: 0 });
  });
}

export const offerTelescope: Offering = ({ self, at, place, body }) => {
  const telescope = self.sittingOnId ? undefined : findTelescope(place.plan.placements, ...at);
  return telescope ? { label: hintToPeer(telescope), press: () => body.lookThrough(telescope) } : null;
};
