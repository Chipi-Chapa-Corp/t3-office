import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { BenchStore } from "../benchStore.ts";
import { Crowd } from "../people/crowd.ts";
import { createSkeleton } from "../people/skeleton.ts";
import { OfficeSoundEngine } from "../soundEngine.ts";
import { standWith } from "../things/testing/standWith.ts";
import type { Deed, Guest, LiveRoom, Moment, Piece, Room } from "../venues/venue.ts";
import { LYING } from "../world/seatPoses.ts";
import { type LivingVenue, raiseVenue, standPiece } from "../venues/livingVenue.ts";
import { joinKits, KIT_UNIT, packModel } from "../world/kitFormat.ts";
import { Kit } from "../world/kitMesh.ts";
import { type Household, moveIn } from "./fittings/fitting.ts";
import { beside } from "./fittings/household.ts";
import type { Window } from "./flat.ts";
import { DAYLIGHT } from "./furnishing.ts";
import { shapeSynthBuilder, synthBuilder } from "./homes/synthBuilder.ts";
import { LINE_FOUR, shapeTramDriver, tramDriver } from "./homes/tramDriver.ts";
import { HOME_PROPS } from "./props/common.ts";
import { STAIRWELL_PROPS } from "./props/stairwell.ts";
import { SYNTH_BUILDER_PROPS } from "./props/synthBuilder.ts";
import { DESTINATIONS } from "./props/sizes.ts";
import { TRAM_DRIVER_PROPS } from "./props/tramDriver.ts";
import { type Bounds, depthOf, footprintsOf, walkFrom } from "./testing/floorPlan.ts";
import { NO_WARES } from "../venues/testing/stubRoom.ts";

const TOUCH = 0.07;
const STANDING = 0.35;
const MOST_CORNERS = 30_000;
const ROOM: Room = { halfWidth: 3.65, back: -6.6, front: 0.76, height: 2.55, deep: 0.5, doorX: -1.5, paint: 0, seed: 1, parts: [{ quad: { x0: -3.65, x1: 3.65, z0: -6.6, z1: 0.76 }, low: 0, high: 2.55 }] };
const benches = new BenchStore(() => undefined, () => 0);
const OUT_OF_EARSHOT = new THREE.Vector3(0, 100, 0);
const HERE = { x: 0, y: 0, z: 0, rotY: 0 };

const packs = { shared: HOME_PROPS, tram: TRAM_DRIVER_PROPS, synth: SYNTH_BUILDER_PROPS, stairwell: STAIRWELL_PROPS };
const models = Object.fromEntries(Object.entries(packs).map(([pack, recipes]) => [pack, Object.entries(recipes).map(([name, make]) => ({ name, geometry: make().build() }))]));
const scaled = ([x, y, z]: Bounds["low"]): Bounds["low"] => [x * KIT_UNIT, y * KIT_UNIT, z * KIT_UNIT];
const packed = Object.values(models)
  .flat()
  .map(({ name, geometry }) => packModel(name, geometry));
const kit = new Kit(joinKits(packed));
const solids = Object.fromEntries(packed.map(({ models: [model] }) => [model!.name, []]));
const bounds = new Map(packed.map(({ models: [model] }): [string, Bounds] => [model!.name, { low: scaled(model!.low), high: scaled(model!.high) }]));

const isPartOf = (part: string, whole: string) => part.startsWith(whole) || (whole === "tram_front" && ["tram_controller", "tram_stool"].includes(part)) || (whole.startsWith("synth_wall") && ["synth_speaker", "synth_sequencer"].includes(part));
const WINDOW: Window = { x: -0.91, z: -0.2, turn: 0, w: 1, h: 1.74, y: 0.6, arch: 0 };
const OPENINGS = [{ x: -2.75, z: -0.2 }, { x: -0.92, z: -0.2 }, { x: 2.05, z: -0.2 }] as const;

function live(household: Household) {
  const venue = moveIn(household);
  const { pieces, moving } = venue.furnish(ROOM);
  const notes = new Map<string, { readonly id: string; readonly work: string; readonly by: string; readonly at: number }>();
  const shown = new Map<string, Piece | boolean>(Object.entries(moving));
  const [play, enter] = [vi.fn<LiveRoom["play"]>(), vi.fn<LiveRoom["enter"]>()];
  let clock = 1000;
  let deeds: Deed[] = [];
  const running = venue.run({
    room: ROOM,
    inWorld: new THREE.Matrix4(),
    sculpt: () => () => undefined,
    wares: NO_WARES,
    notes: {
      read: (name) => notes.get(name) ?? null,
      write: (name, work) => void (work === "" ? notes.delete(name) : notes.set(name, { id: name, work, by: "you", at: clock * 1000 })),
    },
    isTaken: () => false,
    move: (name, piece) => void shown.set(name, piece),
    pose: () => undefined,
    signal: () => undefined,
    show: (name, isShown) => void shown.set(`${name} is shown`, isShown),
    shine: () => undefined,
    play,
    offer: (deed) => void deeds.push(deed),
    bend: () => undefined,
    direct: () => undefined,
    hang: () => undefined,
    inRoom: ({ x, y, z }) => [x, y, z],
    cast: () => undefined,
    prepare: () => undefined,
    noteFrom: (place, copy, name) => notes.get(`${place}-${copy}-${name}`) ?? null,
    enter,
  });
  const step = (seconds: number, rest: Partial<Moment> = {}) => {
    for (const end = clock + seconds; clock < end - 1e-6; ) {
      clock += 1 / 60;
      deeds = [];
      running.step({ dt: 1 / 60, clock, hour: 12, day: 1, guests: [], passers: [], away: [], held: new Set(), ...rest });
    }
  };
  step(1);
  const press = (verb: string) => deeds.find((deed) => deed.verb === verb)!.press();
  return { placed: [...pieces, ...Object.values(moving)], notes, shown, play, enter, step, press, deeds: () => deeds };
}

function raise(household: Household): LivingVenue {
  const raising = raiseVenue({ name: "home", folder: "home", stance: HERE, room: ROOM }, { venue: moveIn(household), kit, solids, walls: null }, benches);
  let raised = raising.next();
  while (!raised.done) raised = raising.next();
  return raised.value;
}

const you = (at: Guest["at"], seat: string | null = null): Pick<Moment, "guests"> => ({ guests: [{ id: "you", name: "you", at, facing: 0, seat, isYou: true }] });

describe.each([
  { who: "tram driver", shell: shapeTramDriver([]), household: tramDriver([WINDOW]), pack: "tram" },
  { who: "synth builder", shell: shapeSynthBuilder([]), household: synthBuilder(), pack: "synth" },
])("the home of the $who", ({ shell, household, pack }) => {
  const placements = live(household).placed.map((piece) => standPiece(HERE, piece));
  const furniture = footprintsOf(placements, (asset) => bounds.get(asset)!);
  const [entrance, ...doors] = shell.doors;
  const reaches = walkFrom([entrance!.x + STANDING, entrance!.z], shell, furniture);

  it("has no piece of furniture inside another", () => {
    const clashes = furniture.flatMap((a, i) => furniture.slice(i + 1).flatMap((b) => (depthOf(a, b) > TOUCH && !isPartOf(a.asset, b.asset) && !isPartOf(b.asset, a.asset) ? [`${a.asset} in ${b.asset}`] : [])));
    expect(clashes).toEqual([]);
  });

  it("can be walked through every door from both sides", () => {
    const blocked = doors.flatMap(({ x, z, turn }) => [-1, 1].flatMap((side) => (reaches([x + Math.sin(turn) * STANDING * side, z + Math.cos(turn) * STANDING * side], 0.15) ? [] : [`${x}, ${z} from side ${side}`])));
    expect(blocked).toEqual([]);
  });

  it("is lived in by somebody whose every place can be walked to", () => {
    const { errandAt } = household.resident;
    const errands = Array.from({ length: 24 * 12 }, (_, i) => errandAt({ clock: i * 32, hour: i / 12, guests: [], knockedAt: -Infinity }));
    const places = new Map([...errands, errandAt({ clock: 5, hour: 17, guests: [], knockedAt: 4 })].map((errand) => [errand.at.join(), errand]));
    expect(places.size).toBeGreaterThan(4);
    const unreachable = [...places.values()].filter(({ at: [x, , z], posture }) => !reaches([x, z], posture === LYING ? 1 : posture ? 0.65 : 0.12));
    expect(unreachable.map(({ at }) => at)).toEqual([]);
  });

  it("is left and slept in at its hours, and never shared with somebody on the same chair", () => {
    const { errandAt } = household.resident;
    const during = (hour: number, rest: Partial<Parameters<typeof errandAt>[0]> = {}) => errandAt({ clock: 480, hour, guests: [], knockedAt: -Infinity, ...rest });
    const day = Array.from({ length: 96 }, (_, i) => during(i / 4));
    expect(day.filter(({ isGoingOut }) => isGoingOut).length).toBeGreaterThan(2);
    expect(day.filter(({ posture }) => posture === LYING).length).toBeGreaterThan(20);
    const usual = during(17);
    expect(during(17, you([usual.at[0], 0, usual.at[2]])).at).not.toEqual(usual.at);
  });

  it("answers a knock by coming to the door and waving, then goes back to work", () => {
    const { errandAt } = household.resident;
    const after = (since: number) => errandAt({ clock: 480 + since, hour: 17, guests: [], knockedAt: 480 });
    expect(after(3).hands?.isWaving).toBe(true);
    const { x, z } = shell.doors[0]!;
    expect(Math.hypot(after(3).at[0] - x, after(3).at[2] - z)).toBeLessThan(1.4);
    expect(after(20).at).not.toEqual(after(3).at);
  });

  it("offers everything it can do to somebody who stands in front of it", () => {
    const placeOf = ({ verb, at }: Deed) => `${verb} at ${at.map((v) => v.toFixed(2)).join(", ")}`;
    const missed = new Map(live(household).deeds().map((deed) => [placeOf(deed), deed.at]));
    const home = raise(household);
    const sounds = new OfficeSoundEngine();
    const [skeleton, crowd] = [createSkeleton(""), new Crowd(async () => new THREE.BufferGeometry())];
    const gate = { prepare: () => undefined, enter: () => undefined };
    const { stage: things } = standWith([]);
    for (const { x0, x1, z0, z1 } of shell.rooms) {
      for (let x = x0 + 0.1; x < x1; x += 0.1) {
        for (let z = z0 + 0.1; z < z1; z += 0.1) {
          if (!reaches([x, z], 0.08)) continue;
          const spot = new THREE.Vector3(x, 0, z);
          const nearestSeat = Math.min(...home.seats.all.map((seat) => Math.hypot(seat.x - x, seat.z - z)));
          home.step({ dt: 1 / 60, clock: 1000, hour: 12, day: 1, focus: OUT_OF_EARSHOT, visitors: [{ id: "you", name: "you", spot, yaw: 0, seat: null, look: "", skeleton, elsewhere: null }], selfId: "you", sounds, benches, crowd, gate, wares: { ...NO_WARES, display: () => undefined }, things });
          for (const at of [...missed.values()]) {
            const found = home.deedNear(spot, Math.atan2(at[0] - x, at[2] - z), { missOf: () => Infinity });
            if (found && found.away < nearestSeat) missed.delete(placeOf(found));
          }
        }
      }
    }
    expect([...missed.keys()]).toEqual([]);
  });

  it("answers everything one can press, for the eye and the ear", () => {
    const silent = live(household)
      .deeds()
      .flatMap(({ verb }, i) => {
        const room = live(household);
        const before = JSON.stringify([...room.shown]);
        room.play.mockClear();
        room.deeds()[i]!.press();
        room.step(0.6);
        return room.play.mock.calls.length > 0 || JSON.stringify([...room.shown]) !== before ? [] : [verb];
      });
    expect(silent).toEqual([]);
  });

  it("never loses a moving piece to a number that is none", () => {
    const room = live(household);
    const lost = () => [...room.shown].flatMap(([name, piece]) => (typeof piece === "boolean" || [...piece.at, piece.turn ?? 0, piece.roll ?? 0, piece.pitch ?? 0].every(Number.isFinite) ? [] : [name]));
    const untouched = lost();
    room.deeds().forEach(({ press }) => press());
    room.step(3);
    expect([...untouched, ...lost()]).toEqual([]);
  });

  it("lets steam and smoke rise without a puff that jumps or bursts", () => {
    const room = live(household);
    const puffs = () => new Map([...room.shown].flatMap(([name, piece]): [string, Piece][] => (typeof piece !== "boolean" && piece.asset === "home_puff" ? [[name, piece]] : [])));
    const burst: string[] = [];
    let before = puffs();
    for (let frame = 0; frame < 240; frame += 1) {
      room.step(1 / 60);
      const now = puffs();
      for (const [name, { at, scale }] of now) {
        const last = before.get(name)!;
        const jumped = Math.hypot(...at.map((v, i) => v - last.at[i]!));
        if (jumped > 0.03 && Math.max(scale![0], last.scale![0]) > 0.01) burst.push(`${name} by ${jumped.toFixed(2)}`);
      }
      before = now;
    }
    expect(before.size).toBeGreaterThan(0);
    expect(burst).toEqual([]);
  });

  it("lets daylight in only where the street front has an opening", () => {
    const { lights } = moveIn(household).furnish(ROOM);
    const daylights = lights.filter(({ color }) => color === DAYLIGHT);
    expect(daylights.length).toBeGreaterThan(0);
    expect(daylights.filter(({ at: [x, , z] }) => !OPENINGS.some((opening) => Math.hypot(opening.x - x, opening.z - z) < 1)).map(({ at }) => at)).toEqual([]);
  });

  it("keeps every piece of furniture under the ceiling", () => {
    const tooTall = placements.filter(({ asset, y, scale }) => y + bounds.get(asset)!.high[1] * (typeof scale === "number" ? scale : scale[1]) > shell.height + 0.005);
    expect(tooTall.map(({ asset }) => asset)).toEqual([]);
  });

  it("uses only models it brings, and brings no more than one place in town may", () => {
    const own = new Set(placements.map(({ asset }) => asset));
    const brought = [...models.shared!, ...models[pack]!];
    expect([...own].filter((asset) => !brought.some(({ name }) => name === asset))).toEqual([]);
    expect(models[pack]!.filter(({ name }) => !own.has(name) && !/_pad_/.test(name)).map(({ name }) => name)).toEqual([]);
    expect(brought.filter(({ name }) => own.has(name) || /_pad_/.test(name)).reduce((sum, { geometry }) => sum + geometry.position.length / 4, 0)).toBeLessThan(MOST_CORNERS);
  });
});

describe("Juno's loop", () => {
  it("answers one step late, and the rack opens for whoever leaves room for the answer", () => {
    const room = live(synthBuilder());
    const open = () => room.deeds().some(({ verb }) => verb === "Climb in behind the rack");
    const setLoop = (pattern: number) => {
      room.notes.set("loop_steps", { id: "loop_steps", work: String(pattern), by: "you", at: 0 });
      room.step(3);
      return open();
    };
    expect([0b11111111, 0b10010101, 0b11001100, 0b00000001].map(setLoop)).toEqual([false, false, false, false]);
    expect([0b01010101, 0b10101010].map(setLoop)).toEqual([true, true]);
    const rack = room.shown.get("loop_rack") as Piece;
    const [edge, hinge] = [-0.6, 0.6].map((across) => beside(rack, [across, 0, 0.3]));
    const swing = new THREE.Line3(new THREE.Vector3(edge![0], 0, edge![2]), new THREE.Vector3(hinge![0], 0, hinge![2]));
    const seat = new THREE.Vector3(2.4, 0, -2.2);
    expect(swing.closestPointToPoint(seat, true, new THREE.Vector3()).distanceTo(seat), "room for Juno at the wall").toBeGreaterThan(0.3);
    room.press("Climb in behind the rack");
    expect(room.enter).toHaveBeenCalledWith("behind_the_rack", String(ROOM.seed));
    expect(setLoop(0b01010111)).toBe(false);
  });
});

describe("line four", () => {
  const carOf = (room: ReturnType<typeof live>) => room.shown.get("line_car") as Piece;
  const inTheCab = you([1.98, 0, -0.92], "tram_stool-0");

  it("runs by itself, faster in a higher notch, and stands still in none", () => {
    const room = live(tramDriver([]));
    const gone = (seconds: number) => {
      const from = carOf(room).at;
      room.step(seconds, inTheCab);
      const to = carOf(room).at;
      return Math.hypot(to[0] - from[0], to[2] - from[2]);
    };
    const press = (code: string) => {
      room.step(1 / 60, { ...inTheCab, held: new Set([code]) });
      room.step(1 / 60, inTheCab);
    };
    const usual = gone(0.5);
    expect(usual).toBeGreaterThan(0.05);
    press("KeyW");
    expect(gone(0.5)).toBeGreaterThan(usual);
    for (let i = 0; i < 9; i += 1) press("KeyS");
    expect(gone(2)).toBe(0);
  });

  it("shows a name that is on no map only while the tram stands at its pole, and then the wall takes the driver in", () => {
    const room = live(tramDriver([]));
    const inTheCab = you([1.98, 0, -0.9], "tram_stool-0-0");
    const nameOnTheRoll = () => DESTINATIONS.findIndex((name) => room.shown.get(`line_${name} is shown`));
    const turnTheRoll = () => {
      room.press("Turn the destination");
      room.step(0.25);
      return nameOnTheRoll();
    };
    expect(Math.max(...Array.from({ length: 5 }, turnTheRoll))).toBe(2);
    room.press("Press for a stop");
    for (let turns = 0; nameOnTheRoll() < 3 && turns < 200; turns += 1) turnTheRoll();
    expect(nameOnTheRoll()).toBe(3);
    expect(room.deeds().map(({ verb }) => verb)).toContain("Get on");
    room.step(1 / 60, { ...inTheCab, held: new Set(["KeyW"]) });
    expect(room.enter).not.toHaveBeenCalled();
    room.step(30, inTheCab);
    expect(room.enter).toHaveBeenCalledWith("line_four", String(ROOM.seed));
  });

  it("remembers who came: a second person in the photo and a second cap", () => {
    const room = live(tramDriver([]));
    const seen = () => ["photo_a_frame", "photo_a_joined", "cap_cap"].map((name) => room.shown.get(`${name} is shown`));
    expect(seen()).toEqual([true, false, false]);
    room.notes.set(`line_four-${ROOM.seed}-together`, { id: "", work: "yes", by: "you", at: 1 });
    room.step(1 / 60);
    expect(seen()).toEqual([false, true, true]);
  });

  it("halts at the pole for somebody who presses there, and goes on", () => {
    const room = live(tramDriver([]));
    room.press("Press for a stop");
    let stoodAt: Piece["at"] | null = null;
    for (let second = 0; second < 90 && !stoodAt; second += 1) {
      const before = carOf(room).at;
      room.step(1);
      const now = carOf(room).at;
      if (Math.hypot(now[0] - before[0], now[2] - before[2]) < 1e-6) stoodAt = now;
    }
    expect(Math.hypot(stoodAt![0] - 3.39, stoodAt![2] + 3.53)).toBeLessThan(0.05);
    room.step(8);
    expect(carOf(room).at).not.toEqual(stoodAt);
  });
});

it("carves no model whose top faces the floor", () => {
  const upsideDown = Object.values(models)
    .flat()
    .filter(({ geometry: { position, normal } }) => {
      const corners = Array.from({ length: position.length / 4 }, (_, i) => ({ y: position[i * 4 + 1]!, up: normal[i * 4 + 1]! }));
      const top = corners.reduce((highest, { y }) => Math.max(highest, y), -Infinity);
      return corners.some(({ y, up }) => y === top && up < -100);
    });
  expect(upsideDown.map(({ name }) => name)).toEqual([]);
});

it("runs the model tram round its line without a jump", () => {
  const step = 0.02;
  for (let travelled = 0; travelled < LINE_FOUR.length; travelled += step) {
    const [here, next] = [LINE_FOUR.at(travelled), LINE_FOUR.at(travelled + step)];
    expect(Math.hypot(next.x - here.x, next.z - here.z)).toBeLessThan(step * 1.01);
    expect(Math.cos(next.turn - here.turn)).toBeGreaterThan(0.99);
  }
});
