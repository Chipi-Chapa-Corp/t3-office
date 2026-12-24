import type { OfficeLayout } from "@t3-office/protocol";
import { buildOfficeWorld3D } from "../../office3dBuilder.ts";
import { Neighbourhood } from "../neighbourhood.ts";
import type { Quarter } from "../quarters/quarter.ts";
import { drawQuarter } from "../quarters/quarterBlueprint.ts";

const FRAMES_TO_SETTLE = 4;

export function drawTown(layout: OfficeLayout): Neighbourhood {
  return new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint, undefined, async (...order) => drawQuarter(...order));
}

export async function walkInto(place: Neighbourhood, { ground }: Quarter): Promise<void> {
  const [x, z] = [(ground.x0 + ground.x1) / 2, (ground.z0 + ground.z1) / 2];
  place.approach(x, z);
  await Promise.resolve();
  await Promise.resolve();
  for (let frame = 0; frame < FRAMES_TO_SETTLE; frame += 1) place.approach(x, z);
}
