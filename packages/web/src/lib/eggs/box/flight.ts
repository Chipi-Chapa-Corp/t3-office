import type { Deed } from "@t3-office/protocol";
import { seeded } from "../../world/random.ts";
import { type Port, PORTS } from "./ports.ts";

export const SHIELDS = 3;
export const TAKES_OFF = 4;
export const LANDS = 2.6;
export const HOLDS = 2.4;
export const SETTLES = 0.7;
export const GOES_HOME = 600;
const SECONDS = 1000;

export type Kind = "turn" | "hit" | "hold" | "pair";

export const STATIONS = ["hit", "pair", "turn", "hit", "pair", "turn", "hold", "hold", "turn", "hit"] as const satisfies readonly Kind[];
export type Station = number;
const ACROSS = 3;
export const FACES = 6;
export const partnerOf = (station: Station): Station => (station + ACROSS) % FACES;

const TURNS = { fewest: 2, most: 4 } as const;
const PATIENCE = { first: 13, sooner: 0.75, least: 7 } as const;
const GAP = { first: 7.5, sooner: 0.7, least: 3 } as const;
const COUNT = { first: 5, more: 1, most: 14 } as const;
const PAIR = { first: 3.6, sooner: 0.2, least: 2.2 } as const;
const SHOVE = { every: 6.5, spread: 3, lasts: 1.1 } as const;

const DEEDS = ["to", "go", "do", "grab", "let", "buzz", "mallet", "hatch", "gadget"] as const;
export type Verb = (typeof DEEDS)[number];
export const say = (verb: Verb, about = 0): string => `${verb} ${about}`;

interface Told {
  readonly verb: Verb;
  readonly about: number;
  readonly who: string;
  readonly at: number;
}

export interface Fault {
  readonly station: Station;
  readonly kind: Kind;
  readonly at: number;
  readonly deadline: number;
  readonly turns: number;
}

export interface Shove {
  readonly at: number;
  readonly angle: number;
}

export interface Plan {
  readonly since: number;
  readonly port: Port;
  readonly pairWithin: number;
  readonly faults: readonly Fault[];
  readonly shoves: readonly Shove[];
}

export interface Trouble extends Fault {
  readonly left: number;
  readonly grabbed: { readonly who: string; readonly at: number } | null;
  readonly pulled: readonly Station[];
}

export interface Flight extends Plan {
  readonly deeds: readonly Told[];
  readonly endsAt: number | null;
  readonly isLost: boolean;
  readonly blown: readonly Fault[];
  readonly mended: readonly number[];
  readonly open: readonly Trouble[];
  readonly shields: number;
  readonly isBuzzed: boolean;
}

interface Logbook {
  readonly heading: Port;
  readonly berth: Port | null;
  readonly since: number;
  readonly wins: readonly number[];
  readonly isCrash: boolean;
}

export interface Voyage extends Logbook {
  readonly flight: Flight | null;
  readonly last: Flight | null;
  readonly mallet: string | null;
  readonly gadget: string | null;
  readonly isHatchOpen: boolean;
}

const NEW: Logbook = { heading: 0, berth: null, since: 0, wins: [], isCrash: false };
const easing = ({ first, sooner, least }: { readonly first: number; readonly sooner: number; readonly least: number }, streak: number): number => Math.max(least, first - sooner * streak);

export function planFlight(since: number, streak: number, port: Port): Plan {
  const random = seeded(1 + (Math.round(since * SECONDS) % 2_000_003));
  const [patience, gap] = [easing(PATIENCE, streak), easing(GAP, streak)];
  const faults: Fault[] = [];
  for (let i = 0; i < Math.min(COUNT.most, COUNT.first + COUNT.more * streak); i += 1) {
    const at = since + TAKES_OFF + i * gap;
    const busy = faults.filter(({ deadline }, k) => deadline > at || k === i - 1).flatMap(({ station, kind }) => (kind === "pair" ? [station, partnerOf(station)] : [station]));
    const free = STATIONS.flatMap((kind, station) => (busy.includes(station) || (kind === "pair" && busy.includes(partnerOf(station))) ? [] : [station]));
    const station = free[Math.floor(random() * free.length)]!;
    faults.push({ station, kind: STATIONS[station]!, at, deadline: at + patience, turns: TURNS.fewest + Math.floor(random() * (TURNS.most - TURNS.fewest + 1)) });
  }
  const lasts = faults.at(-1)!.deadline - since;
  const shoves = Array.from({ length: Math.floor(lasts / SHOVE.every) }, (_, i): Shove => ({ at: since + (i + 1) * SHOVE.every + random() * SHOVE.spread, angle: random() * Math.PI * 2 }));
  return { since, port, pairWithin: easing(PAIR, streak), faults, shoves };
}

export function shoveAt({ shoves }: Plan, clock: number): { readonly angle: number; readonly push: number } | null {
  const shove = shoves.find(({ at }) => clock >= at && clock < at + SHOVE.lasts);
  return shove ? { angle: shove.angle, push: Math.sin(((clock - shove.at) / SHOVE.lasts) * Math.PI) } : null;
}

interface Tried extends Pick<Trouble, "left" | "grabbed" | "pulled"> {
  readonly mendedAt: number | null;
}

const UNTRIED: Tried = { left: 0, grabbed: null, pulled: [], mendedAt: null };

function tryTurns({ turns }: Fault, done: readonly Told[]): Tried {
  let left = turns;
  for (const [i, { at }] of done.entries()) {
    left = left === 0 ? turns : left - 1;
    const next = done[i + 1]?.at ?? Infinity;
    if (left === 0 && next - at > SETTLES) return { ...UNTRIED, mendedAt: at + SETTLES };
  }
  return { ...UNTRIED, left };
}

function tryHold({ station }: Fault, deeds: readonly Told[]): Tried {
  let grabbed: Trouble["grabbed"] = null;
  for (const { verb, about, who, at } of deeds) {
    if (grabbed && at >= grabbed.at + HOLDS) break;
    if (grabbed?.who === who) grabbed = null;
    if (verb === "grab" && about === station && !grabbed) grabbed = { who, at };
  }
  return { ...UNTRIED, grabbed, mendedAt: grabbed && grabbed.at + HOLDS };
}

function tryPair({ station }: Fault, deeds: readonly Told[], within: number, clock: number): Tried {
  const pulls = deeds.filter(({ verb, about }) => verb === "do" && (about === station || about === partnerOf(station)));
  const second = pulls.find(({ about, at }) => pulls.some((first) => first.about !== about && first.at <= at && at - first.at <= within));
  return { ...UNTRIED, pulled: pulls.filter(({ at }) => clock - at <= within).map(({ about }) => about), mendedAt: second?.at ?? null };
}

function attempt(fault: Fault, deeds: readonly Told[], within: number, clock: number): Tried {
  const since = deeds.filter(({ at }) => at >= fault.at && at <= Math.min(clock, fault.deadline));
  const done = since.filter(({ verb, about }) => verb === "do" && about === fault.station);
  if (fault.kind === "turn") return tryTurns(fault, done);
  if (fault.kind === "hold") return tryHold(fault, since);
  if (fault.kind === "pair") return tryPair(fault, since, within, clock);
  return { ...UNTRIED, mendedAt: done[0]?.at ?? null };
}

const isAbout = ({ station, kind }: Fault, about: Station): boolean => station === about || (kind === "pair" && partnerOf(station) === about);

export function fly(plan: Plan, deeds: readonly Told[], clock: number): Flight {
  const buzz = deeds.find(({ verb }) => verb === "buzz");
  const tried = plan.faults.filter(({ at }) => at <= clock).map((fault) => {
    const own = attempt(fault, deeds, plan.pairWithin, clock);
    const isBuzzed = buzz && isAbout(fault, buzz.about) && buzz.at >= fault.at && buzz.at <= fault.deadline;
    const mendedAt = isBuzzed ? Math.min(buzz.at, own.mendedAt ?? Infinity) : own.mendedAt;
    const isMended = mendedAt !== null && mendedAt <= fault.deadline;
    return { fault, own, settlesAt: isMended ? mendedAt : fault.deadline, isMended };
  });
  const blown = tried.filter(({ isMended, settlesAt }) => !isMended && settlesAt <= clock).map(({ fault }) => fault).toSorted((a, b) => a.deadline - b.deadline);
  const lostAt = blown[SHIELDS - 1]?.deadline ?? null;
  const isThrough = tried.length === plan.faults.length;
  const landsAt = isThrough ? Math.max(...tried.map(({ settlesAt }) => settlesAt)) + LANDS : null;
  return {
    ...plan,
    deeds,
    endsAt: lostAt ?? landsAt,
    isLost: lostAt !== null,
    blown,
    mended: tried.filter(({ isMended, settlesAt }) => isMended && settlesAt <= clock).map(({ settlesAt }) => settlesAt),
    open: tried.filter(({ settlesAt }) => settlesAt > clock).map(({ fault, own: { left, grabbed, pulled } }) => ({ ...fault, left, grabbed, pulled })),
    shields: Math.max(0, SHIELDS - blown.length),
    isBuzzed: buzz !== undefined,
  };
}

function hear({ who, what, at }: Deed): Told {
  const [verb, about] = what.split(" ") as [Verb, string];
  return { verb, about: Number(about), who, at: at / SECONDS };
}

export const streakOf = ({ wins }: Pick<Logbook, "wins">): number => wins.length;

function astray({ port, since }: Plan): Port {
  const aside = 1 + (Math.round(since) % (PORTS.length - 1));
  return (port + aside) % PORTS.length;
}

const nextTo = (port: Port): Port => (port + 1) % PORTS.length;

export function readVoyage(brief: string, told: readonly Deed[], clock: number): Voyage {
  let book: Logbook = brief === "" ? NEW : (JSON.parse(brief) as Logbook);
  let up: { readonly plan: Plan; readonly deeds: Told[] } | null = null;
  let last: Flight | null = null;
  let [mallet, gadget, isHatchOpen] = [null as string | null, null as string | null, false];
  const settle = (now: number): Flight | null => {
    const flight = up && fly(up.plan, up.deeds, now);
    if (flight && (flight.endsAt === null || flight.endsAt > now)) return flight;
    if (flight) {
      const [berth, since] = [flight.isLost ? astray(flight) : flight.port, flight.endsAt!];
      book = { heading: nextTo(berth), berth, since, wins: flight.isLost ? [] : [...book.wins, since], isCrash: flight.isLost };
      [up, last] = [null, flight];
    }
    if (now - book.since > GOES_HOME) book = { ...NEW, heading: book.heading, since: now };
    return null;
  };
  for (const deed of told.map(hear)) {
    if (deed.verb === "mallet") mallet = deed.who;
    else if (deed.verb === "gadget") gadget = deed.who;
    else if (deed.verb === "hatch") isHatchOpen = true;
    else if (deed.verb === "to" || deed.verb === "go") {
      if (settle(deed.at)) continue;
      if (deed.verb === "to") book = { ...book, heading: deed.about, since: Math.max(book.since, deed.at) };
      else up = { plan: planFlight(deed.at, streakOf(book), book.heading), deeds: [] };
    } else up?.deeds.push(deed);
  }
  const flight = settle(clock);
  return { ...book, flight, last, mallet, gadget, isHatchOpen };
}

export function writeBrief({ heading, berth, since, wins, isCrash }: Voyage): string {
  return JSON.stringify({ heading, berth, since, wins, isCrash } satisfies Logbook);
}
