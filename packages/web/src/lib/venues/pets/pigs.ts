import type { Vec } from "../../world/sculptor.ts";
import { chanceOf, type Note, sinceOf, type Span, swell } from "./clockwork.ts";
import { LAP, MEADOW, RING } from "./sizes.ts";
import { drawTo, strollAt, type Whereabouts } from "./stroll.ts";
import { headingAt, loopOf, pathOf } from "./track.ts";

export const PIGS = ["Biscuit", "Duchess", "Pip"] as const;
const LAPS = 4;
const TROT = 0.75;
const GALLOP = 1.3;
const GRAZE = { seconds: 11, pace: 0.34 } as const;
const BEHIND = 0.36;
const LINES_UP = 1.6;
const JOINS = -0.62 * Math.PI;
const EDGE = 0.17;
const MEAL: Span = { rise: 1.4, until: 19, gone: 21 };
const HIDING: Span = { rise: 0.5, until: 6, gone: 9 };

export const HIDEOUT: Vec = [-4.48, MEADOW.floor, -6.55];

const round = (angle: number): Vec => [RING.x + Math.sin(angle) * LAP, 0, RING.z + Math.cos(angle) * LAP];
const lap = loopOf(Array.from({ length: 72 }, (_, i) => round(JOINS + 0.9 + (i / 72) * Math.PI * 2)));
const { door, floor, z1, ramp } = MEADOW;
const entry = pathOf([[door.x, floor, z1 - 1.3], [door.x, floor, z1], [door.x, 0, z1 + ramp], [door.x + 0.3, 0, z1 + ramp + 0.35], [-3.2, 0, -2.75], lap.at(0)]);
const LAST_LAP = entry.length + LAPS * lap.length;
const HOME = LAST_LAP + entry.length;

function trailAt(way: number): Whereabouts {
  if (way < entry.length) return { at: entry.at(way), look: headingAt(entry, way) };
  if (way < LAST_LAP) return { at: lap.at(way - entry.length), look: headingAt(lap, way - entry.length) };
  return { at: entry.at(HOME - way), look: headingAt(entry, HOME - way) + Math.PI };
}

export function leadAt(gate: Note, clock: number): number | null {
  if (!gate) return null;
  const since = sinceOf(gate, clock);
  const called = /^home (\d+)$/.exec(gate.work)?.[1];
  const way = called ? Number(called) / 100 + since * GALLOP : (since - LINES_UP) * TROT;
  return way > HOME + PIGS.length * BEHIND + LINES_UP * TROT ? null : way;
}

export const isOnTheLap = (lead: number): boolean => lead > entry.length + PIGS.length * BEHIND && lead < LAST_LAP;

export function callHome(lead: number): string {
  const lapsLeft = Math.floor((LAST_LAP - lead) / lap.length);
  return `home ${Math.round((lead + lapsLeft * lap.length) * 100)}`;
}

const grassAt = (i: number, count: number): Vec => [
  MEADOW.x0 + 0.42 + chanceOf(i, count, 3) * 0.5,
  floor,
  MEADOW.z0 + 1.15 + ((i + chanceOf(i, count, 4)) / PIGS.length) * (z1 - MEADOW.z0 - 1.45),
];

export function pigAt(i: number, clock: number, { gate, lettuce, alarm }: { readonly gate: Note; readonly lettuce: Note; readonly alarm: Note }): Whereabouts {
  const grazing = strollAt(clock, GRAZE.seconds, i / PIGS.length, GRAZE.pace, (count) => grassAt(i, count));
  const meal = swell(sinceOf(lettuce, clock), MEAL);
  const table: Vec = [MEADOW.x1 - EDGE, floor, Number(lettuce?.work ?? 0) + (i - 1) * 0.24];
  const hidden: Whereabouts = { at: [HIDEOUT[0], floor, HIDEOUT[2] + (i - 1) * 0.16], look: Math.PI / 2 };
  const atHome = drawTo(drawTo(grazing, { at: table, look: Math.PI / 2 }, meal), hidden, swell(sinceOf(alarm, clock), HIDING));
  const lead = leadAt(gate, clock);
  if (lead === null) return atHome;
  const way = lead - i * BEHIND;
  if (way < 0) return drawTo(atHome, trailAt(0), Math.max(0, 1 + way / (LINES_UP * TROT)));
  return way < HOME ? trailAt(way) : drawTo(trailAt(HOME), atHome, Math.min(1, (way - HOME) / (LINES_UP * TROT)));
}
