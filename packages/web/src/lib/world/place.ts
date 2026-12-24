import { getOfficeExteriorBounds, type OfficeLayout } from "@t3-office/protocol";
import type { PickupRoad } from "../vehicleRide.ts";
import { WORLD_SCALE } from "../office3dBuilder.ts";
import { getSkateparkWorldRect } from "../skatepark3d.ts";
import { BLOCK_Y, type CityPlan, GROUND_Y, planCity, ROAD_Y, WALK_Y } from "./cityPlan.ts";
import { type OfficePlan, toQuad } from "./officePlan.ts";
import { type GroundPainter, inQuad, type Quad, UNPAINTED } from "./plan.ts";

export interface Footprint {
  readonly width: number;
  readonly depth: number;
  readonly centerX: number;
  readonly centerZ: number;
}

export class Place {
  readonly plan: CityPlan;
  readonly skatepark: Quad;

  constructor(layout: OfficeLayout, footprint: Footprint, ground: GroundPainter = UNPAINTED) {
    const park = getSkateparkWorldRect(layout);
    this.skatepark = { x0: park.minX, x1: park.maxX, z0: park.minZ, z1: park.maxZ };
    this.plan = planCity(
      {
        centerX: footprint.centerX,
        centerZ: footprint.centerZ,
        halfW: footprint.width / 2,
        halfD: footprint.depth / 2,
        skatepark: this.skatepark,
        walkable: toQuad(getOfficeExteriorBounds(layout)),
        hallZ: (layout.hallwayRect.y + layout.hallwayRect.h / 2) * WORLD_SCALE,
      },
      ground,
    );
  }

  get pickupRoad(): PickupRoad {
    return this.plan.pickupRoad;
  }

  sampleGroundY(x: number, z: number): number {
    if (inQuad(this.skatepark, x, z, 0.5)) return GROUND_Y + 0.08;
    const kerb = this.plan.kerbHeightAt(x, z);
    if (kerb !== null) return kerb;
    if (this.plan.raised.some((q) => inQuad(q, x, z))) return WALK_Y;
    if (this.plan.roads.some((q) => inQuad(q, x, z))) return ROAD_Y;
    if (this.plan.paved.some((q) => inQuad(q, x, z)) || this.plan.blocks.some((q) => inQuad(q, x, z))) return BLOCK_Y;
    return this.plan.heightAt(x, z);
  }

  isLawn(plan: OfficePlan, x: number, z: number, pad: number): boolean {
    return inQuad(this.plan.garden, x, z, -pad) && !this.plan.raised.some((q) => inQuad(q, x, z, pad)) && !plan.isIndoor(x, z, 0.45 + pad) && !inQuad(plan.patio, x, z, pad + 0.6);
  }
}
