import * as THREE from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOfficeWorld3D } from "../office3dBuilder.ts";
import { createMap } from "../physics/testing/officeMap.ts";
import { MODELS, stubBrowser } from "../physics/testing/realModels.ts";
import { loadModel } from "../modelLoader.ts";
import { EasterEggs, KonamiTracker } from "./easterEggs.ts";
import { SHOP_EASTER_EGGS } from "./easterEggPlan.ts";
import { Neighbourhood } from "./neighbourhood.ts";
import { drawTown, walkInto } from "./testing/openTown.ts";

beforeAll(async () => {
  stubBrowser();
  await Promise.all(MODELS.map((model) => loadModel(model)));
}, 60_000);

afterAll(() => {
  vi.unstubAllGlobals();
});

describe("KonamiTracker", () => {
  it("triggers on the classic Konami code and recovers from extra leading ArrowUp presses", () => {
    const tracker = new KonamiTracker();
    const seq = [
      "ArrowUp",
      "ArrowUp",
      "ArrowUp",
      "ArrowDown",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "ArrowLeft",
      "ArrowRight",
      "KeyB",
      "KeyA",
    ];
    expect(seq.slice(0, -1).some((code) => tracker.push(code))).toBe(false);
    expect(tracker.push("KeyA")).toBe(true);
    expect(tracker.push("KeyA")).toBe(false);
  });
});

describe("EasterEggs", () => {
  it("wires outdoor & shop easter eggs, portals, Matrix pill, Bonfire, DeLorean, and Konami Chaos mode", () => {
    const layout = createMap(3, 3);
    const place = new Neighbourhood(layout, buildOfficeWorld3D(layout).exteriorFootprint);
    const eggs = new EasterEggs(place.plan, place.garden, place.shops, () => undefined);
    const all = [...place.plan.placements, ...place.garden.placements, ...place.shops.fittings.flat().map(({ placement }) => placement)];

    const delorean = all.find((p) => p.asset === "delorean")!;
    expect(delorean).toBeDefined();
    expect(eggs.hintNear(delorean.x, delorean.z)?.keys[0]?.[1]).toBe("Hit 88 MPH");
    expect(eggs.interactNear(delorean.x, delorean.z, 1000)).toEqual({});
    expect(eggs.banner?.title).toContain("1.21 GIGAWATTS");

    const pills = all.find((p) => p.asset === "matrix_pills")!;
    expect(pills).toBeDefined();
    eggs.interactNear(pills.x, pills.z, 2000);
    expect(eggs.fx.matrix).toBeGreaterThan(0.5);
    eggs.interactNear(pills.x, pills.z, 2500);
    expect(eggs.fx.matrix).toBe(0);

    const briefcase = all.find((p) => p.asset === "pulp_briefcase")!;
    expect(briefcase).toBeDefined();
    eggs.interactNear(briefcase.x, briefcase.z, 3000);
    expect(eggs.fx.golden).toBeGreaterThan(0.5);

    const bonfire = all.find((p) => p.asset === "dark_souls_bonfire")!;
    expect(bonfire).toBeDefined();
    eggs.interactNear(bonfire.x, bonfire.z, 4000);
    expect(eggs.banner?.kind).toBe("bonfire");
    expect(eggs.banner?.title).toBe("BONFIRE LIT");

    for (const [asset, expectedTitle] of [
      ["twin_peaks_sign", "TWIN PEAKS"],
      ["twin_peaks_log", "LOG LADY"],
      ["platform_934", "PLATFORM 9¾"],
      ["sorting_hat_stand", "GRYFFINDOR"],
      ["deadlock_urn", "SOUL URN"],
      ["deadlock_trooper", "SOUL SECURED"],
      ["valheim_portal", "VALHEIM"],
      ["valheim_runestone", "RUNESTONE"],
    ] as const) {
      const found = all.find((p) => p.asset === asset)!;
      expect(found, asset).toBeDefined();
      eggs.interactNear(found.x, found.z, 4500);
      expect(eggs.banner?.title, asset).toContain(expectedTitle);
    }

    const cube = all.find((p) => p.asset === "companion_cube")!;
    expect(cube).toBeDefined();
    const portalResult = eggs.interactNear(cube.x + 1.35, cube.z + 0.55, 5000);
    expect(portalResult?.teleportTo).toBeDefined();
    expect(Math.hypot(portalResult!.teleportTo!.x - cube.x, portalResult!.teleportTo!.z - cube.z)).toBeGreaterThan(4);

    for (const code of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"]) {
      eggs.onKeyCode(code, 6000);
    }
    expect(eggs.fx.chaos).toBeGreaterThan(0.5);
    expect(eggs.fx.bigHeadScale).toBeGreaterThan(2);

    eggs.triggerWasted(7000);
    expect(eggs.banner?.kind).toBe("wasted");
    expect(eggs.fx.wasted).toBeGreaterThan(0.5);

    eggs.update({ dt: 20, eye: new THREE.Vector3(0, 4, 10), focus: new THREE.Vector3(), timeSec: 40, nowMs: 30_000, night: 0.8, clockMinute: 604, player: null });
    expect(eggs.fx.chaos).toBe(0);
    expect(eggs.fx.bigHeadScale).toBe(1);
    expect(eggs.banner).toBeNull();

    eggs.dispose();
  });

  it("wakes up in the shops of a quarter while it is open", async () => {
    const place = drawTown({ ...createMap(3, 3), quarters: ["the-mile"] });
    const eggs = new EasterEggs(place.plan, place.garden, place.shops, () => undefined);
    const known = new Set(Object.values(SHOP_EASTER_EGGS));
    for (const quarter of place.quarters) {
      await walkInto(place, quarter);
      const spots = quarter.open!.shops.fittings.flat().filter(({ placement }) => known.has(placement.asset)).map(({ placement }) => placement);
      const heard = () => spots.filter(({ x, z }) => eggs.hintNear(x, z));
      expect(spots.length).toBeGreaterThan(4);
      eggs.follow(place);
      expect(heard()).toEqual(spots);
      place.approach(quarter.ground.x0 - 200, quarter.ground.z0);
      eggs.follow(place);
      expect(heard()).toEqual([]);
    }
    eggs.dispose();
  });
});
