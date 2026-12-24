import { findOfficeArea, type OfficeLayout, roomArea, type ThingFrame, type ThingSpot } from "@t3-office/protocol";
import { toQuad } from "../world/officePlan.ts";
import type { Place } from "../world/place.ts";
import { inQuad, type Quad } from "../world/plan.ts";

const STREET = "street";

export interface FramedSpot {
  readonly frame: ThingFrame;
  readonly origin: { readonly x: number; readonly z: number };
}

function awayFrom({ x0, x1, z0, z1 }: Quad, x: number, z: number): number {
  return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
}

function cornerOf({ x0, x1, z0, z1 }: Quad, { isEast, isSouth }: Pick<ThingFrame, "isEast" | "isSouth">): FramedSpot["origin"] {
  return { x: isEast ? x1 : x0, z: isSouth ? z1 : z0 };
}

export class ThingAreas {
  readonly #layout: OfficeLayout;
  readonly #lot: Quad;
  readonly #skatepark: Quad;

  constructor(layout: OfficeLayout, { plan, skatepark }: Pick<Place, "plan" | "skatepark">) {
    this.#layout = layout;
    this.#lot = plan.garden;
    this.#skatepark = skatepark;
  }

  frameAt(x: number, z: number): FramedSpot {
    const { area, quad } = this.#nearest(x, z);
    const isEast = area !== STREET && x > (quad.x0 + quad.x1) / 2;
    const frame = { area, isEast, isSouth: z > (quad.z0 + quad.z1) / 2 };
    return { frame, origin: cornerOf(quad, frame) };
  }

  isSouthOnStreet(z: number): boolean {
    return z > (this.#lot.z0 + this.#lot.z1) / 2;
  }

  streetOrigin(isSouth: boolean): FramedSpot["origin"] {
    return cornerOf(this.#lot, { isEast: false, isSouth });
  }

  originOf(frame: ThingFrame): FramedSpot["origin"] | null {
    const quad = this.#quadOf(frame.area);
    return quad && cornerOf(quad, frame);
  }

  isUnderRoof(x: number, z: number): boolean {
    const { area, quad } = this.#nearest(x, z);
    return (area === "hall" || area.startsWith("room:")) && inQuad(quad, x, z);
  }

  #nearest(x: number, z: number): { readonly area: string; readonly quad: Quad } {
    const lot = { area: STREET, quad: this.#lot };
    if (inQuad(this.#skatepark, x, z, 1)) return { area: "skatepark", quad: this.#skatepark };
    if (!inQuad(this.#lot, x, z)) return lot;
    const { x0, x1, z0, z1 } = this.#lot;
    const toStreet = Math.min(x - x0, x1 - x, z - z0, z1 - z);
    const office = [...this.#layout.rooms.map(({ id }) => roomArea(id)), "hall", "patio"].map((area) => ({ area, quad: this.#quadOf(area)! }));
    const nearest = office.reduce((best, next) => (awayFrom(next.quad, x, z) < awayFrom(best.quad, x, z) ? next : best));
    return awayFrom(nearest.quad, x, z) < toStreet ? nearest : lot;
  }

  #quadOf(area: string): Quad | null {
    if (area === STREET) return this.#lot;
    if (area === "skatepark") return this.#skatepark;
    const rect = findOfficeArea(this.#layout, area);
    return rect && toQuad(rect);
  }
}

export function moveSpot({ at: [x, y, z], turn }: ThingSpot, by: FramedSpot["origin"], sign: 1 | -1): ThingSpot {
  return { at: [x + by.x * sign, y, z + by.z * sign], turn };
}
