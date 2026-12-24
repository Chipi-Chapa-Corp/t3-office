import { WORLD_SCALE } from "@t3-office/protocol";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KitBatch } from "../world/kitBatch.ts";
import { moveSpot } from "./areas.ts";
import { shootAt } from "./ballPlay.ts";
import { KINDS } from "./catalog.ts";
import { roll } from "./flight.ts";
import { hoopAt, RING, touchHoop } from "./hoop.ts";
import { Nets } from "./nets.ts";
import { AT_REST } from "./thing.ts";
import { areas, HERE, standWith, startTheClock, stopTheClock } from "./testing/standWith.ts";

const FRAME = 1 / 60;
const SPEEDS_UP = 15;
const HAND = { height: 1.1, ahead: 0.3 } as const;
const leather = KINDS.basketball!.body;
if (leather.type !== "round") throw new Error("a basketball is round");

function luck(): () => number {
  let state = 11;
  return () => (state = (state * 48271) % 2147483647) / 2147483647;
}

function hoopAhead(distance: number, turned = 0) {
  const rotY = Math.PI + turned;
  const ring = { x: HERE.x, z: HERE.z + HAND.ahead + distance };
  return { asset: "hoop", x: ring.x - Math.sin(rotY) * RING.ahead, y: 0, z: ring.z - Math.cos(rotY) * RING.ahead, rotY, scale: 1 };
}

function shareOfHits(distance: number, pace: number): number {
  const hoop = hoopAt(hoopAhead(distance));
  const from = new THREE.Vector3(HERE.x, 1.7, HERE.z + HAND.ahead);
  const nets = new Nets([hoopAhead(distance)]);
  const hits = Array.from({ length: 200 }, () => {
    const path = roll({ at: from, turn: new THREE.Quaternion(), velocity: shootAt([hoop], from, 0, pace)!, spin: new THREE.Vector3() }, leather as Extract<typeof leather, { type: "round" }>, { colliders: [], hoops: [hoop], rise: 0, groundAt: () => 0 });
    return path.some(({ at }, i) => i > 0 && nets.catch(path[i - 1]!.at, at));
  });
  return hits.filter(Boolean).length / hits.length;
}

beforeEach(stopTheClock);
afterEach(() => {
  startTheClock();
  vi.restoreAllMocks();
});

describe("a shot at the hoop", () => {
  it.each([[0.8, 0], [2, 0.5], [4.5, 0], [4.5, -0.9], [7, 0.4], [9, 0]])("falls through the ring from %s m when nothing goes wrong", (distance, turned) => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { scored, press, pass } = standWith(["basketball"], { hoops: [hoopAhead(distance, turned)] });
    press("E");
    press("E", 400);
    for (let i = 0; i < 80; i += 1) pass(50);
    expect(scored).toHaveLength(1);
  });

  it("goes in nearly always from close by, less often from further away and on the run", () => {
    vi.spyOn(Math, "random").mockImplementation(luck());
    const [close, line, far, running] = [shareOfHits(1.5, 0), shareOfHits(4.5, 0), shareOfHits(8.5, 0), shareOfHits(4.5, 5)];
    expect(close).toBeGreaterThan(0.9);
    expect(line).toBeGreaterThan(0.6);
    expect(line).toBeLessThan(close);
    expect(far).toBeGreaterThan(0.15);
    expect(far).toBeLessThan(line - 0.15);
    expect(running).toBeLessThan(line - 0.15);
  });

  it("is an ordinary throw with the back to the hoop or from behind the board", () => {
    const { ring } = hoopAt(hoopAhead(3));
    const at = new THREE.Vector3(HERE.x, 1.7, HERE.z);
    expect(shootAt([hoopAt(hoopAhead(3))], at, Math.PI, 0)).toBeNull();
    expect(shootAt([hoopAt(hoopAhead(3))], ring.clone().add(new THREE.Vector3(0, -1, 2)), Math.PI, 0)).toBeNull();
  });
});

it("a ball bounces off the board and the ring instead of flying through them", () => {
  const random = luck();
  const hoop = hoopAt(hoopAhead(3));
  let touched = 0;
  for (let i = 0; i < 300; i += 1) {
    const from = new THREE.Vector3(HERE.x + (random() - 0.5) * 5, 0.5 + random() * 3, HERE.z + (random() - 0.2) * 7);
    if (touchHoop(hoop, from, 0.14, new THREE.Vector3()) > 0) continue;
    const velocity = hoop.ring.clone().add(new THREE.Vector3(random() - 0.5, random(), random() - 0.5)).sub(from).setLength(6 + random() * 8);
    const path = roll({ at: from, turn: new THREE.Quaternion(), velocity, spin: new THREE.Vector3() }, { type: "round", radius: 0.14, bounce: 0.76, drag: 1.2 }, { colliders: [], hoops: [hoop], rise: 0, groundAt: () => 0 });
    const depths = path.map(({ at }) => touchHoop(hoop, new THREE.Vector3(...at), 0.14, new THREE.Vector3()));
    expect(Math.max(...depths)).toBeLessThan(0.07);
    if (Math.max(...depths) > -0.05) touched += 1;
  }
  expect(touched).toBeGreaterThan(100);
});

it("the net moves when a ball falls through it from above, and hangs still again", () => {
  const nets = new Nets([hoopAhead(3), hoopAhead(9)]);
  const posed: [number, THREE.Matrix4][] = [];
  nets.attach({ pose: (index: number, place: THREE.Matrix4) => posed.push([index, place.clone()]) } as unknown as KitBatch, 4);
  const { x, y, z } = nets.hoops[1]!.ring;
  expect(nets.catch([x, y - 0.2, z], [x, y + 0.2, z])).toBe(false);
  expect(nets.catch([x + 0.4, y + 0.2, z], [x + 0.4, y - 0.2, z])).toBe(false);
  expect(nets.live()).toBe(false);
  expect(nets.catch([x, y + 0.2, z - 0.1], [x, y - 0.2, z + 0.1])).toBe(true);
  const hem = () => new THREE.Vector3(0, -0.42, 0).applyMatrix4(posed.at(-1)![1]).sub(nets.hoops[1]!.ring);
  let [lowest, furthest, frames] = [0, 0, 0];
  for (; nets.live(); frames += 1) {
    const { x: aside, y: drop, z: ahead } = hem();
    [lowest, furthest] = [Math.min(lowest, drop), Math.max(furthest, Math.hypot(aside, ahead))];
    vi.advanceTimersByTime(FRAME * 1000);
  }
  expect(posed.every(([index]) => index === 5)).toBe(true);
  expect(lowest).toBeLessThan(-0.5);
  expect(furthest).toBeGreaterThan(0.08);
  expect(frames).toBeLessThan(3 / FRAME);
  expect(hem().distanceTo(new THREE.Vector3(0, -0.42, 0))).toBeLessThan(0.01);
});

describe("the scoreboard at the hoop", () => {
  function shoot(kinds: readonly string[], distance: number) {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const stand = standWith(kinds, { hoops: [hoopAhead(distance)] });
    const { frame, origin } = areas.frameAt(HERE.x - 2, HERE.z);
    stand.store.update({ id: "tally:home", step: 0, place: { type: "left", since: 0, frame, spot: moveSpot({ at: [HERE.x - 2, 0, HERE.z], turn: [0, 0, 0, 1] }, origin, -1), flight: null } });
    const frames = (count: number) => {
      for (let i = 0; i < count; i += 1) {
        stand.pass(50);
        stand.hands.live(stand.world);
      }
    };
    stand.press("E");
    stand.press("E", 400);
    return { ...stand, frames };
  }

  it("counts a basket once, where it stands, for the one who threw", () => {
    const { store, sent, frames } = shoot(["basketball", "tally"], 2);
    frames(80);
    expect(sent.filter(({ type }) => type === "count_thing")).toHaveLength(1);
    expect(store.get("tally:home")).toMatchObject({ step: 1, place: { type: "left", flight: null } });
  });

  it("leaves the counting to whoever sent the ball on after them", () => {
    const { store, sent, frames } = shoot(["basketball", "tally"], 7);
    const { place } = store.get("basketball:home")!;
    if (place.type !== "left") throw new Error("the ball is still in the hands");
    store.update({ id: "basketball:home", step: 0, place: { ...place, spot: { ...place.spot, at: [place.spot.at[0] + 0.5, place.spot.at[1], place.spot.at[2]] } } });
    frames(80);
    expect(sent.some(({ type }) => type === "count_thing")).toBe(false);
  });

  it("shows two digits on both sides and starts again after ninety-nine", () => {
    const shown = (step: number) => KINDS.tally!.pieces({ ...AT_REST, step }).slice(1).map(({ asset }) => asset.at(-1)).join("");
    expect([0, 7, 42, 99, 100].map(shown)).toEqual(["0000", "0707", "4242", "9999", "0000"]);
  });
});

describe("a football at the feet", () => {
  it.each([
    ["straight ahead at a walk", 0, 4],
    ["straight ahead at full speed", 0, 13.6],
    ["along a bend", 0.35, 8],
    ["along a tight bend", -1.2, 6],
  ])("stays about a metre ahead of whoever runs %s", (_way, turning, pace) => {
    const { stage, hands, world, pass } = standWith(["ball"]);
    const { self } = world;
    const gaps: number[] = [];
    let speed = 0;
    for (let time = 0; time < 6; time += FRAME) {
      speed += (pace - speed) * FRAME * SPEEDS_UP;
      if (time > 1) self.angle += turning * FRAME;
      [self.vx, self.vy] = [(Math.sin(self.angle) * speed) / WORLD_SCALE, (Math.cos(self.angle) * speed) / WORLD_SCALE];
      self.x += self.vx * FRAME;
      self.y += self.vy * FRAME;
      pass(FRAME * 1000);
      hands.live(world);
      const { at } = stage.loose[0]!.spot;
      gaps.push(Math.hypot(at[0] - self.x * WORLD_SCALE, at[2] - self.y * WORLD_SCALE));
    }
    expect(Math.max(...gaps)).toBeLessThan(2.2);
    expect(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toBeGreaterThan(0.45);
  });

  it("stays where it lies when somebody runs past it at arm's length", () => {
    const { hands, world, sent, pass } = standWith(["ball"]);
    const { self } = world;
    self.x += 0.9 / WORLD_SCALE;
    self.vy = 5 / WORLD_SCALE;
    for (let frame = 0; frame < 60; frame += 1) {
      self.y += self.vy * FRAME;
      pass(FRAME * 1000);
      hands.live(world);
    }
    expect(sent).toEqual([]);
  });

  it("flies far and straight with Q, while a boule is still picked up", () => {
    const { stage, hands, world, sent, press, pass } = standWith(["ball"]);
    pass(0);
    expect(hands.hint(world, Infinity)?.keys).toContainEqual(["Q", "Kick"]);
    press("Q", 0);
    expect(sent.at(-1)?.type).toBe("kick_thing");
    pass(8_000);
    const { at } = stage.loose[0]!.spot;
    expect(at[2] - HERE.z).toBeGreaterThan(9);
    expect(Math.abs(at[0] - HERE.x)).toBeLessThan(0.1);
    const bowls = standWith(["boule"]);
    bowls.press("Q", 0);
    expect(bowls.sent.at(-1)?.type).toBe("take_thing");
  });
});
