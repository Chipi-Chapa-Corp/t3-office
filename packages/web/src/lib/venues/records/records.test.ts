import { LONGEST_WORK } from "@t3-office/protocol";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { SAMPLE_RATE } from "../../audio/dsp.ts";
import { SCORES } from "../../audio/music.ts";
import { KIT_UNIT } from "../../world/kitFormat.ts";
import type { Vec } from "../../world/sculptor.ts";
import { wrapGeometry } from "../../world/testing/kitModels.ts";
import type { Guest } from "../venue.ts";
import { Crate } from "./crate.ts";
import { before, standsAt } from "./layout.ts";
import { hasPin, NO_PINS, playPins, readPins, STEP_SECONDS, STEPS, TEETH, togglePin, writePins } from "./pins.ts";
import { readRecording, TEMPOS, titleOf, writeRecording } from "./recording.ts";
import { SHELL } from "./shell.ts";
import { ALBUMS, PIT } from "./sizes.ts";

describe("the floor", () => {
  it("reaches under the rim of the pit all the way round, and leaves the pit open", () => {
    const floor = new THREE.Mesh(wrapGeometry(SHELL.floor().build()), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    floor.scale.setScalar(KIT_UNIT);
    floor.updateMatrixWorld();
    const isFloorAt = (radius: number) => (turn: number) =>
      new THREE.Raycaster(new THREE.Vector3(PIT.x + Math.cos(turn) * radius, 1, PIT.z + Math.sin(turn) * radius), new THREE.Vector3(0, -1, 0)).intersectObject(floor).length > 0;
    const turns = Array.from({ length: 180 }, (_, i) => (i / 90) * Math.PI);
    expect(turns.filter((turn) => !isFloorAt(PIT.rim)(turn))).toEqual([]);
    expect(turns.filter(isFloorAt(PIT.wall))).toEqual([]);
  });
});

describe("a visitor", () => {
  it("is served by what they stand before and look at, not by what is behind their back", () => {
    const visitor = (at: Vec, facing: number): Guest => ({ id: "ann", name: "Ann", at, facing, seat: null, isYou: true });
    const crate = before([0, 0, -3], 0);
    expect(standsAt(visitor(crate.at, 0), crate)).toBe(true);
    expect(standsAt(visitor(crate.at, Math.PI), crate)).toBe(false);
    expect(standsAt(visitor([0, 0, -6], 0), crate)).toBe(false);
  });
});

describe("the pin drum", () => {
  const tune = [[0, 0], [4, 8], [8, 3], [8, 5]].reduce((pins, [step, tooth]) => togglePin(pins, step!, tooth!), NO_PINS);
  const powerIn = (loop: Float32Array, step: number) => loop.subarray(Math.round(step * STEP_SECONDS * SAMPLE_RATE), Math.round((step + 1) * STEP_SECONDS * SAMPLE_RATE)).reduce((sum, value) => sum + value * value, 0);

  it("keeps a melody in a note that anybody can read back, and turns away what is not one", () => {
    expect(readPins(writePins(tune))).toEqual(tune);
    expect(readPins(writePins(NO_PINS))).toEqual(NO_PINS);
    const full = Array.from({ length: STEPS }, () => 2 ** TEETH.length - 1);
    expect(readPins(writePins(full))).toEqual(full);
    for (const text of ["hello", "", `${writePins(tune)}0`]) expect(readPins(text)).toBeNull();
  });

  it("takes a pin out where one is", () => {
    expect(hasPin(tune, 8, 5)).toBe(true);
    expect(hasPin(togglePin(tune, 8, 5), 8, 5)).toBe(false);
    expect(hasPin(togglePin(tune, 8, 5), 8, 3)).toBe(true);
  });

  it("sounds where the pins are, is silent without pins, and never clips when all of them are set", () => {
    const loop = playPins(tune);
    expect(loop.length / SAMPLE_RATE).toBeCloseTo(STEPS * STEP_SECONDS, 3);
    expect(powerIn(loop, 0)).toBeGreaterThan(powerIn(loop, 3) * 10);
    expect(powerIn(loop, 4)).toBeGreaterThan(powerIn(loop, 7) * 10);
    expect(playPins(NO_PINS).every((value) => value === 0)).toBe(true);
    const loudest = playPins(Array.from({ length: STEPS }, () => 2 ** TEETH.length - 1)).reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(loudest).toBeLessThanOrEqual(0.701);
  });
});

describe("a crate of records", () => {
  const facing = (crate: Crate, index: number) => new THREE.Vector3(0, 1, 0).transformDirection(crate.poseOf(index, new THREE.Matrix4()));
  const spotOf = (crate: Crate, index: number) => new THREE.Vector3().setFromMatrixPosition(crate.poseOf(index, new THREE.Matrix4()));
  const settle = (crate: Crate) => {
    for (let i = 0; i < 200; i += 1) if (!crate.step(1 / 60)) return i;
    return null;
  };

  it("leans the sleeves you have passed towards you and shows the one behind them", () => {
    const crate = new Crate(ALBUMS.length);
    crate.turnTo(3);
    settle(crate);
    for (const passed of [0, 1, 2]) expect(facing(crate, passed).z).toBeGreaterThan(0.3);
    for (const waiting of [3, 4, 9]) expect(facing(crate, waiting).z).toBeLessThan(0);
  });

  it("lifts the sleeve in view for somebody who stands there, and only that one", () => {
    const crate = new Crate(ALBUMS.length);
    crate.turnTo(3);
    crate.attend(true);
    settle(crate);
    expect(spotOf(crate, 3).y).toBeGreaterThan(0.1);
    for (const other of [0, 2, 4, 9]) expect(spotOf(crate, other).y).toBe(0);
  });

  it("comes to rest, keeps the sleeves in order and starts again after the last one", () => {
    const crate = new Crate(ALBUMS.length);
    crate.turnTo(ALBUMS.length - 1);
    expect(settle(crate)).toBeGreaterThan(5);
    const feet = ALBUMS.map((_, i) => spotOf(crate, i).z);
    expect([...feet].sort((a, b) => b - a)).toEqual(feet);
    expect(crate.after()).toBe(0);
  });
});

describe("a recording", () => {
  it("travels as a short text, whether it is an album or a melody of your own", () => {
    const own = { kind: "own", pins: togglePin(NO_PINS, 3, 8) } as const;
    for (const recording of [...ALBUMS.map((album) => ({ kind: "album", album }) as const), own]) {
      expect(readRecording(writeRecording(recording))).toEqual(recording);
      expect(writeRecording(recording).length).toBeLessThanOrEqual(LONGEST_WORK);
      expect(titleOf(recording)).toMatch(/\w/);
    }
    for (const text of ["", "own:", "polka"]) expect(readRecording(text)).toBeNull();
  });

  it("knows the beat of every album", () => {
    expect(TEMPOS).toEqual(Object.fromEntries(Object.entries(SCORES).map(([album, { bpm }]) => [album, bpm])));
  });
});
