import type { Deed } from "@t3-office/protocol";
import { describe, expect, it } from "vitest";
import { type Fault, FACES, GOES_HOME, HOLDS, partnerOf, planFlight, readVoyage, say, SETTLES, SHIELDS, STATIONS, streakOf, type Voyage, writeBrief } from "./flight.ts";
import { PORTS } from "./ports.ts";

const START = 5_000;
const told = (who: string, what: string, at: number): Deed => ({ who, what, at: at * 1000 });

function mend({ station, kind, turns }: Fault, at: number, who: string, partner = who): Deed[] {
  if (kind === "turn") return Array.from({ length: turns }, (_, i) => told(who, say("do", station), at + i * 0.3));
  if (kind === "hold") return [told(who, say("grab", station), at)];
  if (kind === "pair") return [told(who, say("do", station), at), told(partner, say("do", partnerOf(station)), at + 1)];
  return [told(who, say("do", station), at)];
}

function fly(since: number, streak: number, isSpared: (fault: Fault, i: number) => boolean = () => false): Deed[] {
  const { faults } = planFlight(since, streak, 0);
  const deeds = faults.flatMap((fault, i) => (isSpared(fault, i) ? [] : mend(fault, fault.at + 1, `crew${i}`)));
  return [told("me", say("go"), since), ...deeds].toSorted((a, b) => a.at - b.at);
}

const after = (deeds: readonly Deed[], seconds = 200): Voyage => readVoyage("", deeds, deeds.at(-1)!.at / 1000 + seconds);

describe("a flight", () => {
  it("lands where the dial pointed when everything is mended", () => {
    const voyage = after([told("me", say("to", 3), START - 5), ...fly(START, 0)]);
    expect(voyage).toMatchObject({ flight: null, berth: 3, isCrash: false });
    expect(streakOf(voyage)).toBe(1);
    expect(voyage.last!.shields).toBe(SHIELDS);
  });

  it("loses a shield for every missed fault, and its way with the last one", () => {
    for (const missed of [1, 2]) {
      const voyage = after(fly(START, 0, (_, i) => i < missed));
      expect(voyage.last!.shields).toBe(SHIELDS - missed);
      expect(voyage).toMatchObject({ berth: 0, isCrash: false });
    }
    const lost = after(fly(START, 0, (_, i) => i < SHIELDS));
    expect(lost).toMatchObject({ isCrash: true, wins: [] });
    expect(lost.berth).not.toBe(0);
  });

  it("is the same for everybody, whenever they join", () => {
    const deeds = fly(START, 0, (_, i) => i === 1);
    const now = START + 21;
    const heard = deeds.filter(({ at }) => at <= now * 1000);
    expect(readVoyage("", heard, now)).toEqual(readVoyage("", deeds.slice(0, heard.length), now));
    expect(readVoyage("", heard, now).flight!.open.every(({ at, deadline }) => at <= now && deadline > now)).toBe(true);
  });

  it("gets harder with every flight in a row, never needs one hand twice, and always leaves a way out", () => {
    const plans = Array.from({ length: 12 }, (_, streak) => planFlight(START + streak, streak, 0));
    const pace = plans.map(({ faults }) => faults[1]!.at - faults[0]!.at);
    expect(pace).toEqual(pace.toSorted((a, b) => b - a));
    for (const { faults } of plans) for (const [i, fault] of faults.entries()) {
      const stations = ({ station, kind }: Fault) => (kind === "pair" ? [station, partnerOf(station)] : [station]);
      const clashing = faults.slice(0, i).filter(({ deadline, station, kind }) => deadline > fault.at && stations({ station, kind } as Fault).some((each) => stations(fault).includes(each)));
      expect(clashing).toEqual([]);
    }
  });

  it("goes home when nobody has flown for a while, and forgets the row", () => {
    const deeds = fly(START, 0);
    expect(after(deeds, GOES_HOME - 60).berth).toBe(0);
    expect(after(deeds, GOES_HOME + 60)).toMatchObject({ berth: null, wins: [] });
  });

  it("goes on after its log is started again", () => {
    const voyage = after(fly(START, 0));
    const next = readVoyage(writeBrief(voyage), fly(START + 300, 1), START + 600);
    expect(streakOf(next)).toBe(2);
  });
});

describe("a fault", () => {
  const first = (kind: Fault["kind"]) => {
    for (let since = START; ; since += 1) {
      const fault = planFlight(since, 0, 0).faults[0]!;
      if (fault.kind === kind) return { fault, since };
    }
  };
  const isMended = (since: number, deeds: readonly Deed[], at: number) => readVoyage("", [told("me", say("go"), since), ...deeds], at).flight!.mended.length === 1;

  it("springs open again when somebody turns too far", () => {
    const { fault, since } = first("turn");
    const turns = (count: number) => Array.from({ length: count }, (_, i) => told("me", say("do", fault.station), fault.at + 1 + i * 0.3));
    const later = fault.at + 1 + fault.turns * 2 * 0.3 + SETTLES + 1;
    expect(isMended(since, turns(fault.turns - 1), later)).toBe(false);
    expect(isMended(since, turns(fault.turns), later)).toBe(true);
    expect(isMended(since, turns(fault.turns + 1), later)).toBe(false);
  });

  it("wants a hand that stays", () => {
    const { fault, since } = first("hold");
    const [grab, let_] = [told("me", say("grab", fault.station), fault.at + 1), told("me", say("let", fault.station), fault.at + 1 + HOLDS / 2)];
    const later = fault.at + 1 + HOLDS + 0.1;
    expect(isMended(since, [grab], later)).toBe(true);
    expect(isMended(since, [grab, let_], later)).toBe(false);
  });

  it("wants both sides of the console within a moment, from anybody", () => {
    const { fault, since } = first("pair");
    const pull = (who: string, station: number, after: number) => told(who, say("do", station), fault.at + after);
    const other = partnerOf(fault.station);
    expect(Math.abs(other - fault.station)).toBe(FACES / 2);
    expect(isMended(since, [pull("me", fault.station, 1), pull("you", other, 2)], fault.at + 3)).toBe(true);
    expect(isMended(since, [pull("me", fault.station, 1), pull("me", fault.station, 2)], fault.at + 3)).toBe(false);
    expect(isMended(since, [pull("me", fault.station, 1), pull("me", other, 8)], fault.at + 9)).toBe(false);
  });

  it("can be hummed away once in a flight", () => {
    const { since } = first("pair");
    const { faults } = planFlight(since, 0, 0);
    const hum = ({ station, at }: Fault) => told("me", say("buzz", station), at + 0.5);
    const later = faults[1]!.at + 1;
    expect(readVoyage("", [told("me", say("go"), since), hum(faults[0]!), hum(faults[1]!)], later).flight!.mended).toHaveLength(1);
  });
});

describe("the ports", () => {
  it("fit the dial, and every station has a deed", () => {
    expect(PORTS).toHaveLength(7);
    expect(new Set(STATIONS)).toEqual(new Set(["turn", "hit", "hold", "pair"]));
  });
});
