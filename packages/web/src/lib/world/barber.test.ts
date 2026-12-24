import { decodeLook, defaultLook, encodeLook, type Look, LOOK_OPTIONS } from "@t3-office/protocol";
import { expect, it } from "vitest";
import { Barber } from "./barber.ts";

const CHAIR = "seat:barber_chair-1-1";
const ANN = defaultLook("Ann");

function visit(before: Partial<Look>) {
  let look = encodeLook({ ...ANN, ...before });
  const barber = new Barber((next) => (look = next));
  return { barber, look: () => decodeLook(look), press: (code: string, seat: string | null = CHAIR, repeat = false) => barber.press({ code, repeat }, seat, () => look), finish: () => barber.finish(look) };
}

it("goes through every cut and comes back to the first, without ever covering the head", () => {
  const { press, look } = visit({});
  const cuts = LOOK_OPTIONS.hair.map(() => (press("ArrowRight"), look().hair));
  expect(new Set(cuts)).toEqual(new Set(LOOK_OPTIONS.hair.filter((cut) => cut !== "hijab")));
  expect(cuts.at(-2)).toBe(ANN.hair);
  press("ArrowLeft");
  press("ArrowUp");
  press("ArrowDown");
  expect(look()).toEqual({ ...ANN, hat: "none" });
});

it("leaves a headscarf alone and keeps the person seated", () => {
  const { press, look } = visit({ hair: "hijab" });
  for (const code of ["ArrowRight", "ArrowUp", "KeyB"]) expect(press(code)).toBe(true);
  expect(look()).toEqual({ ...ANN, hair: "hijab" });
});

it("takes the hat off for the cut and gives it back at the end", () => {
  const hat = LOOK_OPTIONS.hat.find((option) => option !== "none")!;
  const { press, look, finish } = visit({ hat });
  press("ArrowRight");
  press("KeyB");
  expect(look().hat).toBe("none");
  finish();
  expect(look().hat).toBe(hat);
  expect(look().hair).not.toBe(ANN.hair);
});

it("cuts once for a held key and only in the chair", () => {
  const { press, look } = visit({});
  expect(press("ArrowRight", null)).toBe(false);
  expect(press("KeyE")).toBe(false);
  expect(press("ArrowRight", CHAIR, true)).toBe(true);
  expect(look()).toEqual(ANN);
});

it("lets everybody near see hair fall once for each cut, in the colour it had", () => {
  const barber = new Barber(() => undefined);
  const falls: number[] = [];
  const see = (look: Look, sittingOnId: string | null) => barber.watch([{ id: "ann", look: encodeLook(look), sittingOnId }], () => ({ x: 0, z: 0 }), (_, color) => falls.push(color));
  const cut: Look = { ...ANN, hair: "buzz", hairColor: LOOK_OPTIONS.hairColor[3]! };
  see(ANN, null);
  see(ANN, CHAIR);
  see(cut, CHAIR);
  see(cut, CHAIR);
  see(ANN, null);
  expect(falls).toEqual([ANN.hairColor]);
});
