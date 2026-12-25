import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { stubBrowser } from "../physics/testing/realModels.ts";
import { raiseBuildings } from "./architecture.ts";
import { FACADE, NIGHT } from "./facadeShader.ts";
import { NIGHT_OWLS } from "./windows.ts";
import { MASONRY_UNIT } from "./masonry.ts";
import { SIGNS } from "./houseRow.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { type Building, toLocalSpot } from "./plan.ts";
import { heightOf } from "./site.ts";

const ORNAMENT = 4;
const TOWER_TOP = 14;
const DEEPEST_PIT = 1.2;
const LONGEST_WALL = 40;
const LONGEST_DARK_RUN = 5;
const SEED_STEPS = 65535;

beforeAll(stubBrowser);
afterAll(() => {
  vi.unstubAllGlobals();
});

function planTown(rooms: number): readonly Building[] {
  const layout = { ...createMap(rooms, 7), quarters: [] };
  return new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan.buildings;
}

it("packs every building of the city where the plan puts it", () => {
  const buildings = planTown(8);
  for (const building of buildings) {
    const [{ x, z, stone }] = raiseBuildings([building], 0) as [ReturnType<typeof raiseBuildings>[number]];
    const [cos, sin] = [Math.cos(building.rotY), Math.sin(building.rotY)];
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < stone.position.length; i += 4) {
      const [dx, dz] = [x + stone.position[i]! * MASONRY_UNIT - building.x, z + stone.position[i + 2]! * MASONRY_UNIT - building.z];
      [dx * cos - dz * sin, stone.position[i + 1]! * MASONRY_UNIT, dx * sin + dz * cos].forEach((value, axis) => {
        low[axis] = Math.min(low[axis]!, value);
        high[axis] = Math.max(high[axis]!, value);
      });
    }
    const name = `${building.kind} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`;
    expect(low[0], name).toBeGreaterThan(-building.w / 2 - ORNAMENT);
    expect(high[0], name).toBeLessThan(building.w / 2 + ORNAMENT);
    expect(low[1], name).toBeGreaterThan(building.kind === "hall" ? -DEEPEST_PIT : -0.01);
    expect(high[1], name).toBeGreaterThan(heightOf(building) * 0.6);
    expect(high[1], name).toBeLessThan(heightOf(building) + TOWER_TOP);
    expect(low[2], name).toBeGreaterThan(-building.d - ORNAMENT);
    expect(high[2], name).toBeLessThan(ORNAMENT);
  }
});

it.each([0, 1, 2, 3, 5, 8])("keeps every wall within reach of its block around %i rooms", (rooms) => {
  let longest = 0;
  for (const { stone, shade } of raiseBuildings(planTown(rooms), 0)) {
    for (const { position, index } of [stone, shade]) {
      for (let i = 0; i < index.length; i += 3) {
        for (const axis of [0, 1, 2]) {
          const at = [index[i]!, index[i + 1]!, index[i + 2]!].map((vertex) => position[vertex * 4 + axis]!);
          longest = Math.max(longest, Math.max(...at) - Math.min(...at));
        }
      }
    }
  }
  expect(longest * MASONRY_UNIT).toBeLessThan(LONGEST_WALL);
});

it("lights the monuments from below at night and leaves the horizon drowsy", () => {
  const nights = new Map<Building["kind"], Set<number>>();
  const materials = new Set<number>(Object.values(FACADE));
  for (const building of planTown(3)) {
    for (const { stone } of raiseBuildings([building], 0)) {
      const seen = nights.get(building.kind) ?? new Set();
      for (let i = 3; i < stone.style.length; i += 4) {
        const material = stone.style[i]! % NIGHT.drowsy;
        seen.add(materials.has(material) ? stone.style[i]! - material : NaN);
      }
      nights.set(building.kind, seen);
    }
  }
  for (const kind of ["cathedral", "minster", "belfry", "opera", "gate", "church"] as const) expect(nights.get(kind), kind).toEqual(new Set([NIGHT.floodlit]));
  for (const kind of ["backdrop", "horizon"] as const) expect(nights.get(kind), kind).toEqual(new Set([NIGHT.drowsy]));
  for (const kind of ["shop", "brewery", "water_tower"] as const) expect(nights.get(kind), kind).toEqual(new Set([NIGHT.homely]));
});

it("lets a few hearths smoke, and only for those who stand near", () => {
  const isSmoke = ({ style }: { readonly style: ArrayLike<number> }, vertex: number) => style[vertex * 4 + 3]! % NIGHT.drowsy === FACADE.smoke;
  const homes = raiseBuildings(planTown(3), 0).map(({ stone }) => stone);
  const smoking = homes.filter((stone) => stone.index.some((vertex) => isSmoke(stone, vertex)));
  expect(smoking.length).toBeGreaterThan(0);
  expect(smoking.length).toBeLessThan(homes.length);
  for (const stone of homes) expect(stone.index.subarray(0, stone.shown[2]).some((vertex) => isSmoke(stone, vertex))).toBe(false);
});

it("keeps a light on all night in every house and never leaves a long row of dark rooms", () => {
  for (const building of planTown(3).filter(({ kind }) => kind === "shop")) {
    const [{ stone }] = raiseBuildings([building], 0) as [ReturnType<typeof raiseBuildings>[number]];
    const rooms: number[] = [];
    for (let i = 3; i < stone.style.length; i += 16) {
      const seed = stone.plan[i]! / SEED_STEPS;
      if (stone.style[i]! % NIGHT.drowsy === FACADE.pane && seed !== rooms.at(-1)) rooms.push(seed);
    }
    const nights = rooms.map((seed) => (seed > 1 - NIGHT_OWLS ? "lit" : "dark")).join(" ");
    expect(nights.split("lit").every((run) => run.split("dark").length - 1 <= LONGEST_DARK_RUN), nights).toBe(true);
    expect(nights).toContain("lit");
  }
});

it("never lets ivy grow across a window", () => {
  let leaves = 0;
  for (const building of planTown(8).filter(({ kind }) => kind === "shop")) {
    const [{ stone }] = raiseBuildings([building], 0) as [ReturnType<typeof raiseBuildings>[number]];
    const sheets = Array.from({ length: stone.style.length / 16 }, (_, quad) => {
      const [nx, nz] = [stone.normal[quad * 16]! / 127, stone.normal[quad * 16 + 2]! / 127];
      const corners = [0, 1, 2, 3].map((corner) => [0, 1, 2].map((axis) => stone.position[(quad * 4 + corner) * 4 + axis]! * MASONRY_UNIT) as [number, number, number]);
      const across = corners.map(([x, , z]) => x * nz - z * nx);
      const up = corners.map(([, y]) => y);
      return { kind: stone.style[quad * 16 + 3]! % NIGHT.drowsy, nx, nz, out: corners[0]![0] * nx + corners[0]![2] * nz, left: Math.min(...across), right: Math.max(...across), low: Math.min(...up), high: Math.max(...up) };
    });
    const panes = sheets.filter(({ kind, nx, nz }) => kind === FACADE.pane && Math.hypot(nx, nz) > 0.9);
    for (const ivy of sheets.filter(({ kind }) => kind === FACADE.ivy)) {
      leaves += 1;
      const covered = panes.filter((pane) => pane.nx * ivy.nx + pane.nz * ivy.nz > 0.98 && Math.abs(pane.out - ivy.out) < 1 && Math.min(pane.right, ivy.right) - Math.max(pane.left, ivy.left) > 0.01 && Math.min(pane.high, ivy.high) - Math.max(pane.low, ivy.low) > 0.01);
      expect(covered, `${building.style} at ${building.x.toFixed(1)}, ${building.z.toFixed(1)}`).toEqual([]);
    }
  }
  expect(leaves).toBeGreaterThan(30);
});

it("sets pools of light at the foot of the gate, the church and the library", () => {
  const layout = createMap(3, 7);
  const { buildings, glows } = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint).plan;
  for (const kind of ["gate", "church", "LIBRARY"] as const) {
    const building = buildings.find((candidate) => candidate.kind === kind || SIGNS[candidate.sign] === kind)!;
    const pools = glows.filter((glow) => Math.hypot(glow.x - building.x, glow.z - building.z) < building.w / 2 + building.d + 1).map(({ x, z }) => toLocalSpot(building, x, z));
    expect(pools.filter(({ across, out }) => Math.abs(across) < building.w / 2 + 1 && out < 2 && out > -building.d - 1).length, kind).toBeGreaterThanOrEqual(4);
  }
});
