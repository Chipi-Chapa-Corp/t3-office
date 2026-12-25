import * as THREE from "three";
import { BODY_SLAB, type Collider, distanceToCollider, WORLD_SCALE } from "@t3-office/protocol";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bakeVenue } from "../../../../bake/bakeVenue.ts";
import { BenchStore } from "../../benchStore.ts";
import { elbowsAround } from "../../people/bystanders.ts";
import { Crowd } from "../../people/crowd.ts";
import { emptyFigure } from "../../people/figures.ts";
import { createSkeleton } from "../../people/skeleton.ts";
import { stubBrowser } from "../../physics/testing/realModels.ts";
import { PLAYER_COLLISION_RADIUS } from "../../playerMotion.ts";
import { OfficeSoundEngine } from "../../soundEngine.ts";
import { standWith } from "../../things/testing/standWith.ts";
import type { VenueFrame } from "../../venues/livingVenue.ts";
import { Residents } from "../../venues/residents.ts";
import { Venues } from "../../venues/venues.ts";
import { OPEN_HOUSES } from "../../world/houseRow.ts";
import { HOUSES } from "../../world/houses/open/addresses.ts";
import { BLOCK_Y } from "../../world/levels.ts";
import { type Building, toLocalSpot, toWorldSpot } from "../../world/plan.ts";
import { emptyFlatsIn, flatAt, flatsIn } from "./index.ts";
import * as synth from "./synth_builder/models.ts";
import * as tram from "./tram_driver/models.ts";

const EYES_SHUT = { missOf: () => Infinity };
const HOUSE: Building = { ...OPEN_HOUSES.south_street_63, x: 40, z: -25, rotY: 0.7 };
const PACKS = { tram_driver: bakeVenue(tram.MODELS, tram.WALLS), synth_builder: bakeVenue(synth.MODELS, synth.WALLS) };
const EMIL = flatAt("south_street_63", "1b");
const LANDING = [-2.3, -3.2] as const;
const INSIDE = [0.6, -2.4] as const;

function visit() {
  const flats = flatsIn([HOUSE]);
  const home = flats.find(({ key }) => key === EMIL)!;
  const venues = new Venues(flats, emptyFlatsIn([HOUSE]));
  let clock = 5000;
  const benches = new BenchStore(() => undefined, () => clock * 1000);
  const sounds = new OfficeSoundEngine();
  const played = vi.spyOn(sounds, "play");
  const crowd = new Crowd(async () => emptyFigure());
  const skeleton = createSkeleton("");
  const gate = { prepare: () => undefined, enter: () => undefined };
  const entered = vi.spyOn(crowd, "enter");
  const residents = new Residents();
  const { stage: things, wares } = standWith([]);
  const spotAt = ([across, out]: readonly [number, number]) => {
    const { x, z } = toWorldSpot(home.stance, across, out);
    return new THREE.Vector3(x, home.stance.y, z);
  };
  const wait = async (seconds: number, at: readonly [number, number], hour = 12) => {
    const spot = spotAt(at);
    const frame: Omit<VenueFrame, "clock"> = { dt: 1 / 20, hour, day: 1, focus: spot, visitors: [{ id: "you", name: "you", spot, yaw: 0, seat: null, look: "", skeleton, elsewhere: null }], selfId: "you", sounds, benches, crowd, gate, wares, things };
    for (let time = 0; time < seconds; time += 1 / 20) {
      clock += 1 / 20;
      venues.step({ ...frame, clock });
      residents.step(venues.homes, crowd, spot, clock, 1 / 20);
      await Promise.resolve();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const blocks = (at: readonly [number, number]) => {
    const { x, z } = spotAt(at);
    const feet = home.stance.y - BLOCK_Y;
    const isInTheWay = ({ bottom, top }: Collider) => bottom < feet + BODY_SLAB.to && top > feet + BODY_SLAB.from;
    return venues.collidersNear(x, z).some((collider) => isInTheWay(collider) && distanceToCollider(collider, x / WORLD_SCALE, z / WORLD_SCALE) <= 0);
  };
  const isLetIn = (hour = 12) =>
    vi.waitFor(async () => {
      await wait(0.25, LANDING, hour);
      expect(venues.isLocked(EMIL)).toBe(false);
    });
  const tenant = () => {
    const { x, z } = entered.mock.results[0]!.value.skeleton.root.getWorldPosition(new THREE.Vector3());
    const { across, out } = toLocalSpot(home.stance, x, z);
    return [across, out] as const;
  };
  const { door } = flatAt("south_street_63", "0b");
  const below = toWorldSpot(HOUSE, door.x - 0.5, door.z);
  const downstairs = new THREE.Vector3(below.x, BLOCK_Y + HOUSES.south_street_63.plan.storeys[0]!.y, below.z);
  return { home, venues, residents, downstairs, wait, isLetIn, blocks, spotAt, played, tenant, deed: (at: readonly [number, number]) => venues.deedNear(spotAt(at), HOUSE.rotY + Math.PI / 2, EYES_SHUT) };
}

beforeEach(() => {
  stubBrowser();
  vi.stubGlobal("fetch", async () => new Response(PACKS.tram_driver.slice(0)));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a flat behind a knock", () => {
  it("stays shut and costs no furniture until somebody knocks", async () => {
    const { venues, wait, blocks, home } = visit();
    await wait(6, LANDING);
    expect(venues.livingIn(EMIL)).toBeNull();
    expect(venues.isLocked(EMIL)).toBe(true);
    expect(blocks([home.knockAt!.x, home.knockAt!.z])).toBe(true);
  });

  it("knocks at a flat nobody lives in as well, and hears that nobody is home", async () => {
    const { venues, wait, played, downstairs } = visit();
    await wait(1, LANDING);
    const knock = venues.deedNear(downstairs, 0, EYES_SHUT)!;
    expect(knock.verb).toBe("Knock");
    expect(knock.hint.note).toBeUndefined();
    knock.press();
    await wait(2, LANDING);
    expect(played).toHaveBeenCalledTimes(1);
    expect(venues.deedNear(downstairs, 0, EYES_SHUT)!.hint.note).toBe("Nobody home");
    await wait(4, LANDING);
    expect(venues.deedNear(downstairs, 0, EYES_SHUT)!.hint.note).toBeUndefined();
  });

  it("opens to a knock from the landing, and only then", async () => {
    const { venues, wait, isLetIn, blocks, deed, played, home } = visit();
    await wait(1, LANDING);
    expect(deed(INSIDE)).toBeNull();
    const knock = deed(LANDING)!;
    expect(knock.verb).toBe("Knock");
    knock.press();
    await wait(0.5, LANDING);
    expect(played).toHaveBeenCalledTimes(1);
    expect(venues.isLocked(EMIL)).toBe(true);
    await isLetIn();
    expect(blocks([home.knockAt!.x, home.knockAt!.z])).toBe(false);
  });

  it("falls shut when nobody went in, and never on somebody who did", async () => {
    const outside = visit();
    await outside.wait(1, LANDING);
    outside.deed(LANDING)!.press();
    await outside.wait(24, LANDING);
    expect(outside.venues.isLocked(EMIL)).toBe(true);
    const inside = visit();
    await inside.wait(1, LANDING);
    inside.deed(LANDING)!.press();
    await inside.isLetIn();
    await inside.wait(60, INSIDE);
    expect(inside.venues.isLocked(EMIL)).toBe(false);
  });

  it("offers what is in the flat to those in it, and nothing through the wall", async () => {
    const { wait, isLetIn, deed, venues, spotAt } = visit();
    await wait(1, LANDING);
    deed(LANDING)!.press();
    await isLetIn();
    expect(deed(LANDING)).toBeNull();
    const parts = EMIL.parts[0]!;
    const verbs = new Set<string>();
    for (let x = parts.x0 + 0.2; x < parts.x1; x += 0.3) for (let z = parts.z0 + 0.2; z < parts.z1; z += 0.3) verbs.add(deed([x, z])?.verb ?? "");
    expect(verbs.size).toBeGreaterThan(8);
    expect(venues.livingAt(spotAt(INSIDE))).not.toBeNull();
    const upstairs = spotAt(INSIDE);
    upstairs.y += 2.75;
    expect(venues.livingAt(upstairs)).toBeNull();
  });

  it("has a tenant who comes to the door, then goes about the day without walking through anything", async () => {
    const { wait, isLetIn, deed, blocks, venues, tenant } = visit();
    await wait(1, LANDING);
    deed(LANDING)!.press();
    await isLetIn();
    await wait(6, LANDING);
    expect(Math.hypot(tenant()[0] - EMIL.door.x, tenant()[1] - EMIL.door.z)).toBeLessThan(1.4);
    const seats: (readonly [number, number])[] = [];
    const [through, sentTo, reached] = [[] as string[], new Set<string>(), new Set<string>()];
    let before = tenant();
    for (let time = 0; time < 200; time += 1 / 20) {
      await wait(1 / 20, INSIDE);
      const { at, posture } = venues.livingIn(EMIL)!.errand!;
      const here = tenant();
      sentTo.add(at.join());
      if (Math.hypot(here[0] - at[0], here[1] - at[2]) < 0.45) reached.add(at.join());
      if (posture) seats.push([at[0], at[2]]);
      expect(Math.hypot(here[0] - before[0], here[1] - before[1])).toBeLessThan(0.12);
      if (blocks(here) && !seats.some(([x, z]) => Math.hypot(x - here[0], z - here[1]) < 0.75)) through.push(here.map((v) => v.toFixed(2)).join(", "));
      before = here;
    }
    expect(sentTo.size).toBeGreaterThan(2);
    expect([...sentTo].filter((place) => !reached.has(place))).toEqual([]);
    expect(through).toEqual([]);
  }, 60_000);

  it("leaves a way in past the tenant who opened the door", async () => {
    const { wait, isLetIn, deed, venues, spotAt, residents } = visit();
    await wait(1, LANDING);
    deed(LANDING)!.press();
    await isLetIn();
    await wait(6, LANDING);
    const [tenant] = residents.present();
    const isFree = (at: readonly [number, number]) => {
      const spot = spotAt(at);
      const [x, y] = [spot.x / WORLD_SCALE, spot.z / WORLD_SCALE];
      const feet = spot.y - BLOCK_Y;
      return [...venues.collidersNear(spot.x, spot.z).filter(({ bottom, top }) => bottom < feet + BODY_SLAB.to && top > feet + BODY_SLAB.from), ...elbowsAround({ id: "you", at: spot }, [tenant!], 0)].every((collider) => distanceToCollider(collider, x, y) >= PLAYER_COLLISION_RADIUS);
    };
    const way = [[0, 0]] as [number, number][];
    const seen = new Set(["0,0"]);
    const spotOf = ([i, k]: readonly [number, number]) => [-1 + i * 0.05, -3.2 + k * 0.05] as const;
    for (const [i, k] of way) for (const next of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]] as [number, number][]) {
      if (seen.has(next.join()) || Math.max(Math.abs(next[0]), Math.abs(next[1])) > 60 || !isFree(spotOf(next))) continue;
      seen.add(next.join());
      way.push(next);
    }
    expect(way.some((at) => Math.hypot(spotOf(at)[0] - INSIDE[0], spotOf(at)[1] - INSIDE[1]) < 0.2)).toBe(true);
  });

  it("is empty while the tenant is out, and the key is under the mat", async () => {
    const { wait, deed, venues, isLetIn } = visit();
    await wait(1, LANDING, 6);
    const key = deed(LANDING)!;
    expect(key.verb).toBe("Take the key from under the mat");
    key.press();
    await isLetIn(6);
    expect(venues.livingIn(EMIL)!.errand!.isGoingOut).toBe(true);
  });

  it("has solid partitions with free doorways", async () => {
    const { wait, isLetIn, deed, blocks } = visit();
    await wait(1, LANDING);
    deed(LANDING)!.press();
    await isLetIn();
    expect(blocks([2.6, -3.8]), "the wall to the bedroom").toBe(true);
    expect(blocks([1.3, -3.8]), "the bedroom door").toBe(false);
    expect(blocks([-0.35, -3.8]), "the bathroom door").toBe(false);
    expect(blocks([-1.55, -1.6]), "the kitchen door").toBe(false);
    expect(blocks([-1.55, -2.35]), "the wall to the kitchen").toBe(true);
  });
});

describe.each([
  ["tram_driver", tram],
  ["synth_builder", synth],
] as const)("the pack of the %s", (name, { MODELS, ANSWERS }) => {
  it("has an answer for every model", () => {
    expect(Object.keys(MODELS).filter((model) => !(model in ANSWERS))).toEqual([]);
    expect(Object.keys(ANSWERS).filter((model) => !(model in MODELS))).toEqual([]);
  });

  it("is small enough to arrive during a knock", async () => {
    const zipped = await new Response(new Blob([PACKS[name]]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    console.info(`${name}: ${Math.round(zipped.byteLength / 1024)} kB`);
    expect(zipped.byteLength).toBeLessThan(250 * 1024);
  });
});
