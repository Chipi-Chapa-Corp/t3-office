import type * as THREE from "three";
import type { Carver } from "./carver.ts";
import { CITY_PROPS } from "./cityProps.ts";
import { FLORA_RECIPES } from "./flora.ts";
import { type Kit, SHADOW_SUFFIX } from "./kitBatch.ts";
import { OFFICE_PROPS } from "./officeProps.ts";
import { STREET_PROPS } from "./street.ts";

export type Recipes = Record<string, () => THREE.BufferGeometry>;

const FRAME_BUDGET_MS = 5;

function carve(kit: Map<string, THREE.BufferGeometry>, name: string, make: () => Carver): void {
  const carver = make();
  kit.set(name, carver.build());
  const caster = carver.buildCaster();
  if (caster) kit.set(name + SHADOW_SUFFIX, caster);
}

export function makeOfficeKit(): Kit {
  const kit = new Map<string, THREE.BufferGeometry>();
  for (const [name, make] of Object.entries(OFFICE_PROPS)) carve(kit, name, make);
  return kit;
}

export async function makeOutdoorKit(office: Kit): Promise<Kit> {
  const kit = new Map(office);
  const jobs = [
    ...Object.entries(CITY_PROPS).map(([name, make]) => () => carve(kit, name, make)),
    ...Object.entries(STREET_PROPS).map(([name, make]) => () => kit.set(name, make().build())),
    ...Object.entries(FLORA_RECIPES).map(([name, make]) => () => kit.set(name, make())),
  ];
  let started = performance.now();
  for (const job of jobs) {
    job();
    if (performance.now() - started < FRAME_BUDGET_MS) continue;
    await new Promise(requestAnimationFrame);
    started = performance.now();
  }
  return kit;
}
