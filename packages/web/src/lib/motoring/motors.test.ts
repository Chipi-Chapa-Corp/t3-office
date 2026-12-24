import { type Bench, type Collider, createCollider, type DriveThing, getOfficeExteriorBounds, type ThingRequest, WORLD_SCALE } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { createMap } from "../physics/testing/officeMap.ts";
import { ThingAreas } from "../things/areas.ts";
import { ThingStore } from "../things/thingStore.ts";
import { ROAD_Y } from "../world/levels.ts";
import { OfficePlan, toQuad } from "../world/officePlan.ts";
import { planPlace } from "../world/place.ts";
import { GATE } from "./gate.ts";
import type { MotorHome } from "./models.ts";
import { LIGHTS } from "../world/vehicles/fleet.ts";
import { Motors, type MotorWorld } from "./motors.ts";
import { MotorStore } from "./motorStore.ts";

const FRAME = 1000 / 60;
const DELAY = 150;
const layout = createMap(3, 3);
const areas = new ThingAreas(layout, planPlace(layout, { width: 72, depth: 36, centerX: 36, centerZ: 84 }));
const HOMES: readonly MotorHome[] = [0, 9].map((aside, i) => ({ id: `motor:spider-${i}`, model: "spider", x: -60, z: 300 + aside, yaw: Math.PI / 2, paint: 0xffffff, key: "key_spider" }));
const TOWN = { layout, homes: HOMES, gate: null } as const;
const place: MotorWorld["place"] = { traffic: [], open: { thicknessAt: () => 0 }, office: new OfficePlan(layout) };
const nobody = () => false;
const KEY = "goods:car_rental__key_spider-u40-tffffff-100-160-200-1";
const GATE_AT = { x: -48, z: 298.6, rotY: -Math.PI / 2 } as const;
const RACER: MotorHome = { id: "motor:racer-1", model: "racer", x: -60, z: 300, yaw: Math.PI / 2, paint: 0xffffff, key: null };

type Sent = ThingRequest | DriveThing;

class Player {
  readonly store = new MotorStore(() => performance.now());
  readonly motors: Motors;
  seat: string | null = null;
  constructor(readonly id: string, send: (from: Player, request: Sent) => void) {
    this.motors = new Motors(this.store, (request) => send(this, request));
  }
}

function meet(ids: readonly string[], solids: readonly Collider[] = [], world: Pick<MotorWorld, "layout" | "homes" | "gate"> = TOWN) {
  const post: { at: number; deliver: () => void }[] = [];
  let holder: string | null = null;
  let now = 1_000_000;
  const notes = new Map<string, Bench>();
  const things = new ThingStore(() => now);
  things.update({ id: KEY, step: 0, place: { type: "held", by: "ann", isUsed: false } });
  const benches: MotorWorld["benches"] = { get: (id) => notes.get(id) ?? null, work: (id, work) => void notes.set(id, { id, work, by: "somebody", at: now }) };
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
        player.motors.step({ now, dt: FRAME / 1000, selfId: player.id, seat: player.seat, seated, ...world, place, areas, things, dark: 0, rain: 0, benches, heightAt: () => ROAD_Y, solidsNear: () => solids });
        if (player.seat && player.motors.isOver(player.seat)) player.seat = null;
      }
    }
  };
  pass(FRAME / 1000);
  return { players, pass, things };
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

  it("counts as traffic while it rolls and as parked a while after it stops, whoever sits in it", () => {
    const { players: [ann], pass } = meet(["ann"]);
    const { motors } = ann!;
    const atHome = motors.parked;
    expect(atHome).toHaveLength(HOMES.length);
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    pass(3);
    expect([motors.poses.length, motors.parked.length]).toEqual([1, HOMES.length - 1]);
    motors.controls.release("KeyW");
    motors.controls.press("Space");
    pass(9);
    expect([motors.poses.length, motors.parked.length]).toEqual([0, HOMES.length]);
    const { parked } = motors;
    expect(parked).not.toBe(atHome);
    pass(1);
    expect(motors.parked, "traffic looks for a way round only when a car stands somewhere else").toBe(parked);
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
    const { players: [ann], pass } = meet(["ann"], [], { ...TOWN, layout: { ...layout, quarters }, homes: [home] });
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    pass(5);
    expect(carOf(ann!).pose.z > edge).toBe(isRoadOpen);
  });

  it("is locked at home while its key hangs on the hook, calls for whoever takes the key, and stays open wherever it was left", () => {
    const { players: [ann], pass, things } = meet(["ann"]);
    const car = carOf(ann!);
    const door = car.beside(car.model.places[0]!);
    const signals = (seconds: number) => {
      let lit = 0;
      for (let gone = 0; gone < seconds; gone += 0.05) {
        pass(0.05);
        lit |= car.lamps & (LIGHTS.left | LIGHTS.right);
      }
      return lit > 0;
    };
    things.forget([KEY]);
    expect(signals(10)).toBe(false);
    expect([ann!.motors.seatNear(door, nobody), ann!.motors.lockedNear(door)]).toEqual([null, car]);
    things.update({ id: KEY, step: 0, place: { type: "held", by: "bob", isUsed: false } });
    expect(signals(0.2)).toBe(true);
    expect(ann!.motors.lockedNear(door)).toBeNull();
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    pass(3);
    ann!.motors.controls.releaseAll();
    press(ann!, "KeyE");
    things.forget([KEY]);
    pass(4);
    expect(ann!.seat).toBeNull();
    expect(ann!.motors.seatNear(car.beside(car.model.places[0]!), nobody)).not.toBeNull();
    expect(signals(10)).toBe(false);
  });

  it("drives through a barrier that opens in time, and closes behind it for whoever walks", () => {
    const { players: [ann], pass } = meet(["ann"], [], { ...TOWN, homes: [HOMES[0]!], gate: GATE_AT });
    const { gate, controls } = ann!.motors;
    const closed = gate!.colliders.length;
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    let hit = 0;
    for (let i = 0; i < 40; i += 1) {
      pass(0.1);
      hit += ann!.motors.takeKnocks().length;
    }
    expect(carOf(ann!).pose.x).toBeGreaterThan(GATE_AT.x + GATE.long * 2);
    expect(hit).toBe(0);
    controls.releaseAll();
    pass(3);
    expect(gate!.lift).toBe(0);
    expect(gate!.colliders).toHaveLength(closed);
  });

  it("lets nobody into the tin racer under its cover, and drives as far as a friend has wound it up", () => {
    const { players: [ann, bob], pass } = meet(["ann", "bob"], [], { ...TOWN, homes: [RACER] });
    const wheel = carOf(ann!).beside(carOf(ann!).model.places[0]!);
    expect(ann!.motors.seatNear(wheel, nobody)).toBeNull();
    const { x, z } = carOf(bob!).keyhole;
    const { motor } = bob!.motors.keyholeNear([x, z])!;
    for (let turn = 0; turn < 2; turn += 1) {
      bob!.motors.crank(motor);
      pass(0.1);
    }
    sitDown(ann!, []);
    pass(0.5);
    press(ann!, "KeyW");
    pass(14);
    const { clockwork } = carOf(ann!).model;
    const gone = carOf(ann!).pose.x - RACER.x;
    expect(gone).toBeGreaterThan(clockwork!.metresPerTurn * 2);
    expect(gone).toBeLessThan(clockwork!.metresPerTurn * 3);
    for (const player of [ann!, bob!]) {
      expect(carOf(player).isStanding).toBe(true);
      expect(carOf(player).spring!.wound).toBe(0);
    }
    expect(gap(ann!, bob!)).toBeLessThan(0.1);
  });

  it("lets the driver out on the other side when a wall stands at the door", () => {
    const { x, z } = HOMES[0]!;
    const open = meet(["ann"]).players[0]!;
    expect(open.motors.lastStop(sitDown(open, []))[1]).toBeLessThan(z - 1);
    const walled = meet(["ann"], [createCollider(x / WORLD_SCALE, (z - 1.5) / WORLD_SCALE, 100, 5, 3)]).players[0]!;
    expect(walled.motors.lastStop(sitDown(walled, []))[1]).toBeGreaterThan(z + 1);
  });
});
