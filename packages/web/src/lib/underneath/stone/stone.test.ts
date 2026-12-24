import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { composeMatrix } from "../../world/kitBatch.ts";
import { copyOf } from "../copyOf.ts";
import { KNOCK_BEATS } from "../motif.ts";
import { answerTo, PATIENCE, READ_BACK } from "./knocks.ts";
import { engrave, spellName } from "./inscription.ts";
import { MODELS } from "./models.ts";

const knockAt = (pace: number, late = [0, 0, 0]) => KNOCK_BEATS.map((beat, i) => 100 + beat * pace + late[i]!);

describe("knocking on the stone", () => {
  it("answers the first knock with the rhythm", () => {
    expect(answerTo([100], 0)).toBe("repeats");
  });

  it("opens to its own rhythm at any pace, also from an unsteady hand", () => {
    for (const pace of [0.4, 0.625, 1]) expect(answerTo(knockAt(pace), 1)).toBe("opens");
    expect(answerTo(knockAt(0.625, [0.04, -0.03, 0.06]), 1)).toBe("opens");
  });

  it("does not open to three even knocks, but repeats itself", () => {
    expect(answerTo([100, 100.4, 100.8], 1)).toBe("repeats");
  });

  it("tells its rhythm from the same one read back", () => {
    const back = [100, 100.65, 101];
    expect(answerTo(back, 1)).toBe("repeats");
    expect(answerTo(back, 1, READ_BACK)).toBe("opens");
    expect(answerTo(knockAt(0.625), 1, READ_BACK)).toBe("repeats");
  });

  it("lets in whoever has no ear for rhythm in the end", () => {
    expect(answerTo([100, 100.4, 100.8], PATIENCE)).toBe("opens");
  });
});

describe("what is written on the stone", () => {
  it("fits any name in letters the mason knows", () => {
    expect(spellName("Zoe")).toBe("ZOE");
    expect(spellName("Їжак Юрій")).toBe("YIZHAK YURIY");
    expect(spellName("名前")).toBe("YOU");
    expect(spellName("Bartholomew the Third of Somewhere").length).toBeLessThanOrEqual(14);
  });

  it("lines every letter up on the face of a leaning stone, and has each of them carved", () => {
    const headstone = { asset: "headstone", x: 40, y: 0.1, z: -30, rotY: 0.6, roll: -0.08, scale: 0.9 };
    const toStone = composeMatrix(headstone, 1).clone().invert();
    for (const name of ["ZOE", "BARTHOLOMEW TH"]) {
      const letters = engrave(name, "24/12/2026", headstone);
      expect(letters).toHaveLength(name.replace(" ", "").length + 10);
      expect(letters.filter(({ asset }) => !(asset in MODELS))).toEqual([]);
      const spots = letters.map(({ x, y, z }) => new THREE.Vector3(x, y, z).applyMatrix4(toStone));
      expect(Math.max(...spots.map(({ x }) => Math.abs(x)))).toBeLessThan(0.23);
      expect(new Set(spots.map(({ y }) => y.toFixed(3)))).toEqual(new Set(["0.430", "0.310"]));
      expect(new Set(spots.map(({ z }) => z.toFixed(3)))).toEqual(new Set(["0.063"]));
    }
  });

  it("gives everybody a copy of their own, always the same", () => {
    expect(copyOf("discord:1")).toBe(copyOf("discord:1"));
    expect(copyOf("discord:1")).not.toBe(copyOf("discord:2"));
    expect(copyOf("x".repeat(200))).toMatch(/^[a-z0-9]{1,24}$/);
  });
});
