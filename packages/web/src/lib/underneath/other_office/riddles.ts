import type { Deed } from "@t3-office/protocol";
import { echoesOf, type Hold, isWithin, meet, pressedAt, readHolds, secondsOf, type Span, unite } from "./echo.ts";
import { type Stand, TYPISTS } from "./shiftPlan.ts";

export const HELD_OUT = "o";
export const COFFEE = { brewing: 50, drinking: 45 } as const;
export const DECK_PACE = { out: 1.5, back: 3 } as const;
const MOST_SELVES = 3;
const CLERKS = 3;

export const DEEDS = { firstGate: "gate1", secondGate: "gate2", brink: "brink", pour: "pour", take: "take", spill: "spill", ticket: "ticket", down: "down" } as const;
export const DOWN = { depth: 16, waits: 1.5, seconds: 13, stays: 4, returns: 8 } as const;
const ROUND_TRIP = DOWN.waits + DOWN.seconds + DOWN.stays + DOWN.returns;
export const giveTo = (clerk: number): string => `give${clerk}`;

export interface Shift {
  readonly selves: number;
  readonly holds: readonly Hold[];
  readonly firstGate: boolean;
  readonly secondGate: boolean;
  readonly isFirstPassed: boolean;
  readonly isSecondPassed: boolean;
  readonly thirdGateSince: number | null;
  readonly isAcross: boolean;
  readonly deck: number;
  readonly urnReadyAt: number;
  readonly cups: ReadonlySet<string>;
  readonly drinksUntil: readonly number[];
  readonly typing: readonly string[];
  readonly doneSince: number | null;
  readonly ticketSince: number | null;
  readonly downSince: number | null;
}

interface Coffee {
  readonly cups: ReadonlySet<string>;
  readonly urnReadyAt: number;
  readonly drinksUntil: readonly number[];
  readonly allDrinkSince: number | null;
}

function serveCoffee(deeds: readonly Deed[], offered: readonly Span[]): Coffee {
  const cups = new Set<string>();
  const drinksUntil = Array.from({ length: CLERKS }, () => 0);
  let urnReadyAt = 0;
  let allDrinkSince: number | null = null;
  for (const deed of deeds) {
    const [at, { who, what }] = [secondsOf(deed), deed];
    if (what === DEEDS.pour && at >= urnReadyAt && !cups.has(who)) {
      cups.add(who);
      urnReadyAt = at + COFFEE.brewing;
    }
    if (what === DEEDS.take && !cups.has(who) && isWithin(offered, at)) cups.add(who);
    if (what === DEEDS.spill) cups.delete(who);
    const clerk = drinksUntil.findIndex((_, i) => what === giveTo(i));
    if (clerk < 0 || drinksUntil[clerk]! > at || !cups.delete(who)) continue;
    drinksUntil[clerk] = at + COFFEE.drinking;
    if (drinksUntil.every((until) => until > at)) allDrinkSince ??= at;
  }
  return { cups, urnReadyAt, drinksUntil, allDrinkSince };
}

export function deckAt(cranked: readonly Span[], travel: number, clock: number): number {
  let at = 0;
  let since = 0;
  const back = (to: number) => Math.max(0, at - (to - since) * DECK_PACE.back);
  for (const { from, to } of cranked) {
    if (from >= clock) break;
    at = back(from);
    since = Math.min(to, clock);
    at = Math.min(travel, at + (since - from) * DECK_PACE.out);
  }
  return back(clock);
}

export function readShift(deeds: readonly Deed[], present: ReadonlySet<string>, travel: number, clock: number): Shift {
  const since = (what: string) => {
    const deed = deeds.find((told) => told.what === what);
    return deed ? secondsOf(deed) : null;
  };
  const lastRide = deeds.filter(({ what }) => what === DEEDS.down).map(secondsOf).reduce<number | null>((began, at) => (began !== null && at - began < ROUND_TRIP ? began : at), null);
  const holds = readHolds(deeds, present);
  const [first, second, brink] = [since(DEEDS.firstGate), since(DEEDS.secondGate), since(DEEDS.brink)];
  const selves = Math.min(MOST_SELVES, [first, brink].filter((at) => at !== null).length + 1);
  const spans = (stand: Stand) => pressedAt(holds, stand, selves);
  const coffee = serveCoffee(deeds, echoesOf(holds, HELD_OUT, selves));
  const typed = TYPISTS.map(spans);
  const together = typed.reduce(meet).filter(({ from }) => from <= clock);
  return {
    selves,
    holds,
    firstGate: first !== null || isWithin(spans("p"), clock),
    secondGate: second !== null || isWithin(unite(meet(spans("q"), spans("r"))), clock),
    isFirstPassed: first !== null,
    isSecondPassed: second !== null,
    thirdGateSince: coffee.allDrinkSince,
    isAcross: brink !== null,
    deck: deckAt(spans("c"), travel, clock),
    urnReadyAt: coffee.urnReadyAt,
    cups: coffee.cups,
    drinksUntil: coffee.drinksUntil,
    typing: TYPISTS.filter((_, i) => isWithin(typed[i]!, clock)),
    doneSince: brink !== null && together.length > 0 ? Math.min(...together.map(({ from }) => from)) : null,
    ticketSince: since(DEEDS.ticket),
    downSince: lastRide,
  };
}
