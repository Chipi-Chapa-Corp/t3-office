import { expect, it } from "vitest";
import { Balloon } from "./balloon.ts";
import { TOP } from "./balloonFlight.ts";

const NOON = 1_798_200_000;
const AT_THE_TOP = NOON + 40;
const WHOLE_FLIGHT = 120;
const MOORING = { x: 10, z: 20 };

class Viewer {
  readonly balloon = new Balloon(MOORING);

  constructor(now = NOON, ids: readonly string[] = []) {
    this.balloon.step(now, ids);
  }

  climbIn(others: readonly string[] = []): string {
    this.balloon.step(NOON, others);
    return this.balloon.seatNear([MOORING.x + 1.5, MOORING.z])!.id;
  }

  heightAt(now: number, ids: readonly string[]): number {
    this.balloon.step(now, ids);
    return this.balloon.seatAt(ids[0]!).floor - new Viewer().balloon.seatAt(ids[0]!).floor;
  }
}

it("holds four, each in a place of their own, and only takes who stands beside it", () => {
  const viewer = new Viewer();
  const crew: string[] = [];
  for (let i = 0; i < 4; i += 1) crew.push(viewer.climbIn(crew));
  viewer.balloon.step(NOON, crew);
  expect(new Set(crew.map((id) => viewer.balloon.seatAt(id)).map(({ x, z }) => `${x}:${z}`)).size).toBe(4);
  expect(viewer.balloon.seatNear([MOORING.x, MOORING.z])).toBeNull();
  expect(new Viewer().balloon.seatNear([MOORING.x + 4, MOORING.z])).toBeNull();
});

it("rises on the cord, lets nobody in or out in the air and comes down by itself", () => {
  const viewer = new Viewer();
  const waiting = viewer.climbIn();
  viewer.balloon.step(NOON, [waiting]);
  expect(viewer.balloon.doorstep(waiting)).not.toBeNull();
  const flying = viewer.balloon.pull(waiting).id;
  expect(viewer.heightAt(AT_THE_TOP, [flying])).toBeCloseTo(TOP);
  expect(viewer.balloon.doorstep(flying)).toBeNull();
  expect(viewer.balloon.seatNear([MOORING.x, MOORING.z])).toBeNull();
  expect(viewer.balloon.obstacles).toEqual([]);
  expect(viewer.heightAt(NOON + WHOLE_FLIGHT, [flying])).toBe(0);
  expect(viewer.balloon.doorstep(flying)).not.toBeNull();
  expect(viewer.balloon.obstacles).toHaveLength(1);
});

it("hangs at the same height for the crew, for those who come later and after the pilot is gone", () => {
  const pilot = new Viewer();
  const first = pilot.climbIn();
  const guest = pilot.climbIn([first]);
  pilot.balloon.step(NOON, [first, guest]);
  const flying = pilot.balloon.pull(first).id;
  const mate = new Viewer(NOON + 1, [flying, guest]);
  const renewed = mate.balloon.restamp(guest)!.id;
  expect(mate.balloon.restamp(renewed)).toBeNull();
  const height = pilot.heightAt(NOON + 12, [flying, guest]);
  expect(height).toBeGreaterThan(1);
  expect(mate.heightAt(NOON + 12, [guest])).toBeCloseTo(height);
  expect(new Viewer().heightAt(NOON + 12, [renewed])).toBeCloseTo(height);
});

it("comes down early for everybody when anyone pulls the cord at the top, and stays down", () => {
  const pilot = new Viewer();
  const first = pilot.climbIn();
  const second = pilot.climbIn([first]);
  const flying = pilot.balloon.pull(first).id;
  const mate = new Viewer(AT_THE_TOP, [flying, second]);
  const lowering = mate.balloon.pull(second).id;
  for (const now of [AT_THE_TOP + 1, AT_THE_TOP + 15, AT_THE_TOP + 29]) expect(pilot.heightAt(now, [flying, lowering])).toBeCloseTo(mate.heightAt(now, [flying, lowering]));
  expect(pilot.heightAt(AT_THE_TOP + 29, [flying, lowering])).toBe(0);
});

it("goes up once when two pull the cord at the same moment", () => {
  const viewer = new Viewer();
  const first = viewer.climbIn();
  const second = viewer.climbIn([first]);
  const early = viewer.balloon.pull(first).id;
  viewer.balloon.step(NOON + 0.2, [first, second]);
  const late = viewer.balloon.pull(second).id;
  viewer.balloon.step(AT_THE_TOP, [early, late]);
  const lowering = viewer.balloon.pull(first).id;
  expect(viewer.heightAt(AT_THE_TOP + 28.1, [lowering, late])).toBe(0);
});

it("lets the crew walk around the basket, but not onto each other", () => {
  const viewer = new Viewer();
  const id = viewer.climbIn();
  viewer.balloon.step(NOON, [id]);
  const inward = Math.atan2(MOORING.x - viewer.balloon.seatAt(id).x, MOORING.z - viewer.balloon.seatAt(id).z);
  const crew = [id];
  for (let i = 0; i < 3; i += 1) {
    crew.push(viewer.balloon.seatBeyond(id, inward)!.id);
    viewer.balloon.step(NOON, crew);
  }
  expect(new Set(crew).size).toBe(4);
  expect(viewer.balloon.seatBeyond(id, inward)).toBeNull();
  expect(new Viewer(NOON, [id]).balloon.seatBeyond(id, inward + Math.PI)).toBeNull();
});
