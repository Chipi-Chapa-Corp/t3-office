import type { Opening } from "../masonry.ts";
import type { Building, HouseStyle } from "../plan.ts";
import { seeded } from "../random.ts";

export const STEP = { rise: 0.17, tread: 0.2 } as const;
const MARGIN = 0.25;
const WINDOW_ROOM = 1.25;
const RAISED: Readonly<Record<HouseStyle, number>> = { terrace: 0.34, boulevard: 0.17, canal: 0.51, painted: 0.34, deco: 0.17, loft: 0.17, timber: 0.17 };
const CENTRED: ReadonlySet<HouseStyle> = new Set(["deco", "loft"]);
const TWO_FLATS_WIDE = 7.8;

export interface Stoop {
  readonly x: number;
  readonly halfWidth: number;
  readonly front: number;
  readonly top: number;
}

export interface Bulge {
  readonly x: number;
  readonly half: number;
  readonly out: number;
}

export interface GroundPlan {
  readonly door: Opening;
  readonly stoop: Stoop;
  readonly windows: readonly Opening[];
  readonly bay: Bulge | null;
  readonly gate: Opening | null;
}

export function isCentred({ style, w }: Building): boolean {
  return CENTRED.has(style) && w > TWO_FLATS_WIDE;
}

export function gateOf({ style, sign, w }: Building): Opening | null {
  return style === "boulevard" && sign < 0 && w > 7 ? { x: 0, y: 0, w: 1.9, h: 2.78, arch: 0.5 } : null;
}

export function planGround(b: Building): GroundPlan {
  const { style, seed, floors, w } = b;
  const lift = RAISED[style];
  const side = seeded(seed + 7)() < 0.5 ? -1 : 1;
  const gate = gateOf(b);
  const bay = style === "terrace" && w > 5.4 && floors > 1 ? { x: -side * (w / 2 - 1.62), half: 0.72, out: 0.56 } : null;
  const x = isCentred(b) ? 0 : side * (w / 2 - (gate ? 1.18 : 1.35));
  const taken: (readonly [number, number])[] = [[x - 1, x + 1]];
  if (gate) taken.push([-1.3, 1.3]);
  if (bay) taken.push([bay.x - 1.6, bay.x + 1.6]);
  const isTall = style === "canal";
  const windows: Opening[] = [];
  let from = MARGIN - w / 2;
  for (const [low, high] of [...taken.toSorted((a, b) => a[0] - b[0]), [w / 2 - MARGIN, w / 2] as const]) {
    const room = low - from;
    const count = Math.floor(room / WINDOW_ROOM);
    for (let i = 0; i < count; i += 1) {
      windows.push({
        x: from + ((i + 0.5) * room) / count,
        y: isTall ? 0.86 : 0.98,
        w: Math.min(isTall ? 1.24 : 1.02, room / count - 0.22),
        h: isTall ? 1.86 : 1.58,
        arch: style === "painted" || style === "loft" ? 0.2 : 0,
      });
    }
    from = Math.max(from, high);
  }
  return {
    door: { x, y: lift, w: 1.04, h: 2.66 - lift },
    stoop: { x, halfWidth: 0.82, front: STEP.tread * Math.round(lift / STEP.rise), top: lift },
    windows,
    bay,
    gate,
  };
}
