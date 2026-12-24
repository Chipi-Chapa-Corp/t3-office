import { describe, expect, it } from "vitest";
import { TEMPO } from "../motif.ts";
import { type Bearing, BEATS_PER_PHRASE, officeAt, suspect } from "./chant.ts";
import { answered, isAnswered, PEDALS, tread } from "./organ.ts";

const DT = 1 / 60;
const LOOKS_AT_THE_ORGAN = Math.PI;

function walkIn(behave: (beat: number) => Partial<Bearing>, phrases: number, reaction = 0.25) {
  let [suspicion, most, metres] = [0, 0, 0];
  for (let seconds = 0; seconds * TEMPO < phrases * BEATS_PER_PHRASE * 60; seconds += DT) {
    const beat = (seconds * TEMPO) / 60;
    const bearing = { beat, speed: 0, turn: LOOKS_AT_THE_ORGAN, isRobed: true, ...behave(beat - (reaction * TEMPO) / 60) };
    suspicion = suspect(suspicion, bearing, DT);
    most = Math.max(most, suspicion);
    metres += bearing.speed * DT;
  }
  return { most, metres };
}

const inTime = (beat: number): Partial<Bearing> => ({ speed: officeAt(beat) === "walk" ? 3 : 0, turn: officeAt(beat) === "turn" ? LOOKS_AT_THE_ORGAN : 0 });

describe("walking with the congregation", () => {
  it("lets whoever moves in time cross the hall unnoticed, also with slow reactions", () => {
    const { most, metres } = walkIn(inTime, 5, 0.3);
    expect(most).toBeLessThan(0.2);
    expect(metres).toBeGreaterThan(70);
  });

  it("notices whoever simply runs through", () => {
    expect(walkIn(() => ({ speed: 4 }), 1).most).toBe(1);
  });

  it("notices whoever comes without a robe, but gives time to turn back", () => {
    expect(walkIn(() => ({ isRobed: false }), 0.25).most).toBeLessThan(1);
    expect(walkIn(() => ({ isRobed: false }), 1).most).toBe(1);
  });

  it("forgives one mistake", () => {
    const stumbles = (beat: number) => (beat > 0.8 && beat < 1.8 ? { speed: 3 } : inTime(beat));
    expect(walkIn(stumbles, 3).most).toBeLessThan(1);
  });
});

describe("the organ", () => {
  const solve = (): string[] => {
    const trodden: string[] = [];
    while (!isAnswered(trodden.map((what) => ({ what })))) {
      const next = PEDALS.map((_, i) => [...trodden, tread(i)]).find((deeds) => answered(deeds.map((what) => ({ what }))) > answered(trodden.map((what) => ({ what }))))!;
      trodden.push(next.at(-1)!);
    }
    return trodden;
  };

  it("is satisfied by the question played backwards", () => {
    expect(solve()).toHaveLength(4);
    expect(PEDALS).toHaveLength(4);
  });

  it("is not satisfied by the question itself, and can be answered after any wrong notes", () => {
    const question = [1, 3, 2, 0].map((pedal) => ({ what: tread(pedal) }));
    expect(isAnswered(question)).toBe(false);
    const wrong = Array.from({ length: 30 }, (_, i) => ({ what: tread((i * 7) % 4) }));
    expect(isAnswered([...wrong, ...solve().map((what) => ({ what }))])).toBe(true);
  });
});
