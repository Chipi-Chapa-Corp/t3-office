import { type Collider, createCollider, type DriveThing, getOfficeExteriorBounds, type ThingRequest, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import { ThingAreas } from "../things/areas.ts";
import { ROAD_Y } from "../world/levels.ts";
import { OfficePlan, toQuad } from "../world/officePlan.ts";
import { planPlace } from "../world/place.ts";
import type { MotorHome } from "./models.ts";
import { Motors, type MotorWorld } from "./motors.ts";
import { MotorStore } from "./motorStore.ts";

const FRAME = 1000 / 60;
const DELAY = 150;
const layout = createMap(3, 3);
const areas = new ThingAreas(layout, planPlace(layout, { width: 72, depth: 36, centerX: 36, centerZ: 84 }));
const HOMES: readonly MotorHome[] = [0, 9].map((aside, i) => ({ id: `motor:spider-${i}`, model: "spider", x: -60, z: 300 + aside, yaw: Math.PI / 2, paint: 0xffffff }));
const place: MotorWorld["place"] = { traffic: [], open: { thicknessAt: () => 0 }, office: new OfficePlan(layout) };
const nobody = () => false;

type Sent = ThingRequest | DriveThing;

class Player {
  readonly store = new MotorStore(() => performance.now());
  readonly motors: Motors;
  seat: string | null = null;
  constructor(readonly id: string, send: (from: Player, request: Sent) => void) {
    this.motors = new Motors(this.store, (request) => send(this, request));
  }
}

function meet(ids: readonly string[], solids: readonly Collider[] = [], world: Pick<MotorWorld, "layout" | "homes"> = { layout, homes: HOMES }) {
  const post: { at: number; deliver: () => void }[] = [];
  let holder: string | null = null;
  let now = 1_000_000;
  const tellAll = (deliver: (player: Player) => void) => {
    for (const player of players) post.push({ at: now + DELAY, deliver: () => deliver(player) });
  };
  const serve = (from: Player, request: Sent) => {
    if (request.type === "drive_thing") {
      if (holder === from.id) tellAll(({ store }) => store.hear(request));
    } else if (request.type === "take_thing") {
      holder ??= from.id;
      const by = holder;
      tellAll(({ store }) => store.update({ id: request.id, step: 0, place: { type: "held", by, isUsed: true } }));
    } else if (request.type === "put_thing" && holder === from.id) {
      holder = null;
      tellAll(({ store }) => store.update({ id: request.id, step: 0, place: { type: "left", since: 0, frame: request.frame, spot: request.spot, flight: null } }));
    }
  };
  const players = ids.map((id) => new Player(id, serve));
  const pass = (seconds: number) => {
    for (const end = now + seconds * 1000; now < end; ) {
      now += FRAME;
      for (const { deliver } of post.filter(({ at }) => at <= now && at > now - FRAME)) deliver();
      const seated = players.flatMap(({ seat }) => seat ?? []);
      for (const player of players) {
        player.motors.step({ now, dt: FRAME / 1000, selfId: player.id, seat: player.seat, seated, ...world, place, areas, dark: 0, rain: 0, heightAt: () => ROAD_Y, solidsNear: () => solids });
        if (player.seat && player.motors.isOver(player.seat)) player.seat = null;
      }
    }
  };
  pass(FRAME / 1000);
  return { players, pass };
}

const press = ({ motors }: Player, code: string) => motors.press({ code, repeat: false });
const carOf = ({ motors }: Player) => motors.all[0]!;
const gap = (a: Player, b: Player) => Math.hypot(carOf(a).pose.x - carOf(b).pose.x, carOf(a).pose.z - carOf(b).pose.z);

function sitDown(player: Player, others: readonly Player[]): string {
  const [x, z] = carOf(player).beside(carOf(player).model.places[others.length]!);
  const seat = player.motors.seatNear([x, z], (id) => others.some((other) => other.seat === id));
  player.seat = seat!.id;
  return seat!.id;
}

describe("a car that people share", () => {
  it("offers the wheel at the left door and the other seat at the right one", () => {
    const { players: [ann] } = meet(["ann"]);
    const [wheel, right] = carOf(ann!).model.places.map((each) => ann!.motors.seatNear(carOf(ann!).beside(each), nobody));
    expect([wheel!.posture.verb, right!.posture.verb]).toEqual(["Drive", "Get in"]);
    expect(ann!.motors.seatNear([-60, 305], nobody)).toBeNull();
  });

  it("goes where its driver drives it, for the driver and for a friend in the next seat, and stays where it was left", () => {
    const { players: [ann, bob], pass } = meet(["ann", "bob"]);
    sitDown(ann!, []);
    sitDown(bob!, [ann!]);
    pass(0.5);
    press(ann!, "KeyW");
    pass(3);
    expect(carOf(ann!).pose.x).toBeGreaterThan(-45);
    expect(gap(ann!, bob!)).toBeLessThan(0.6);
    expect(bob!.motors.doorstep(bob!.seat!)).toBeNull();
    const seat = bob!.motors.seatAt(bob!.seat!)!;
    expect(Math.hypot(seat.x - carOf(bob!).pose.x, seat.z - carOf(bob!).pose.z)).toBeLessThan(1);
    ann!.motors.controls.release("KeyW");
    press(ann!, "KeyE");
    pass(4);
    expect(ann!.seat).toBeNull();
    expect(bob!.seat).not.toBeNull();
    const { x } = carOf(ann!).pose;
    pass(3);
    expect(carOf(ann!).pose.x).toBeCloseTo(x, 2);
    expect(gap(ann!, bob!)).toBeLessThan(0.03);
  });

  it("has one driver: who comes second is put back on the pavement", () => {
    const { players: [ann, bob], pass } = meet(["ann", "bob"]);
    sitDown(ann!, []);
    pass(0.05);
    sitDown(bob!, []);
    pass(1);
    expect([ann!.seat === null, bob!.seat === null]).toEqual([false, true]);
    press(ann!, "KeyW");
    pass(2);
    expect(gap(ann!, bob!)).toBeLessThan(0.6);
  });

  it("does not jump back to an old drive when somebody else takes the wheel", () => {
    const { players: [ann, bob], pass } = meet(["ann", "bob"]);
    sitDown(ann!, []);
    pass(0.1);
    press(ann!, "KeyW");
    pass(2);
    ann!.motors.controls.releaseAll();
    press(ann!, "KeyE");
    pass(4);
    const { x } = carOf(ann!).pose;
    sitDown(bob!, []);
    for (let i = 0; i < 30; i += 1) {
      pass(0.05);
      expect(Math.abs(carOf(ann!).pose.x - x)).toBeLessThan(0.05);
    }
  });

  it.each([[[], false], [["the-mile"], true]] as const)("ends its drive at the edge of the town, with %j open", (quarters, isRoadOpen) => {
    const { x0, x1, z1: edge } = toQuad(getOfficeExteriorBounds(layout));
    const home: MotorHome = { ...HOMES[0]!, x: (x0 + x1) / 2, z: edge - 12, yaw: 0 };
    const { players: [ann], pass } = meet(["ann"], [], { layout: { ...layout, quarters }, homes: [home] });
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    pass(5);
    expect(carOf(ann!).pose.z > edge).toBe(isRoadOpen);
  });

  it("lets the driver out on the other side when a wall stands at the door", () => {
    const { x, z } = HOMES[0]!;
    const open = meet(["ann"]).players[0]!;
    expect(open.motors.lastStop(sitDown(open, []))[1]).toBeLessThan(z - 1);
    const walled = meet(["ann"], [createCollider(x / WORLD_SCALE, (z - 1.5) / WORLD_SCALE, 100, 5, 3)]).players[0]!;
    expect(walled.motors.lastStop(sitDown(walled, []))[1]).toBeGreaterThan(z + 1);
  });
});
