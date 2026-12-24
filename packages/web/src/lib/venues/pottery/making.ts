import type { Look, Made } from "../../things/thing.ts";
import { type Clay, readClay, RINGS, writeClay } from "./clay.ts";
import { GLAZES } from "./glazes.ts";
import type { Dip, Pot } from "./pot.ts";

const DIGITS = 36;
const SHAPE = RINGS + 1;
const DIP = 3;
const SEED = 2;
export const SEEDS = DIGITS ** SEED;
const DRY_AFTER = 20_000;
export const FIRING = 24_000;
export const POT = "pot";
export const NOTE_THROWN = "c";

const digit = (share: number) => Math.round(share * (DIGITS - 1)).toString(DIGITS);
const share = (text: string) => parseInt(text, DIGITS) / (DIGITS - 1);
const writeSeed = (seed: number) => seed.toString(DIGITS).padStart(SEED, "0");
const writeDip = ({ glaze, from, to }: Dip): string => `${glaze}${digit(from)}${digit(to)}`;

function readDips(text: string): Dip[] {
  return Array.from({ length: text.length / DIP }, (_, i) => text.slice(i * DIP, (i + 1) * DIP)).map(([glaze, from, to]) => ({ glaze: Number(glaze), from: share(from!), to: share(to!) }));
}

const shapeIn = (id: string) => id.slice(POT.length + 1, POT.length + 1 + SHAPE);
const seedIn = (id: string) => id.slice(-SEED);
const firedIn = (made: Made) => made.find(({ what }) => what.startsWith("f"));
const dipsIn = (made: Made) => firedIn(made)?.what.slice(1 + SEED) ?? made.flatMap(({ what }) => (what.startsWith("g") ? [what.slice(1)] : [])).join("");

export const namePot = (clay: Clay, seed: number): string => `${POT}:${writeClay(clay)}-${writeSeed(seed)}`;
export const seedOf = (id: string): number => parseInt(seedIn(id), DIGITS);
export const clayIn = (id: string): Clay => readClay(shapeIn(id));
export const dipsOf = (made: Made): Dip[] => readDips(dipsIn(made));
export const isRaw = (made: Made): boolean => made.length > 0 && !firedIn(made);
export const noteDipped = (dip: Dip): string => `g${writeDip(dip)}`;
export const noteFired = (seed: number, dips: readonly Dip[]): string => `f${writeSeed(seed)}${dips.map(writeDip).join("")}`;

function housesOwn(seed: number): string {
  const over = { glaze: (seed * 5 + 2) % GLAZES.length, from: 0.62, to: 1 };
  return [{ glaze: seed % GLAZES.length, from: 0, to: 1 }, ...(seed % 2 ? [over] : [])].map(writeDip).join("");
}

export function lookOfPot(id: string, made: Made, now: number): Look {
  const [[thrown], fired] = [made, firedIn(made)];
  const look = (dips: string, state: string, changesAt = Infinity): Look => ({ asset: [POT, shapeIn(id), dips, state].join("-"), changesAt });
  if (!thrown) return look(housesOwn(seedOf(id)), seedIn(id));
  const dips = dipsIn(made);
  if (fired) return now < fired.at + FIRING ? look(dips, "dry", fired.at + FIRING) : look(dips, fired.what.slice(1, 1 + SEED));
  return dips === "" && now < thrown.at + DRY_AFTER ? look(dips, "wet", thrown.at + DRY_AFTER) : look(dips, "dry");
}

export function potOf(asset: string): Pot {
  const [, shape, dips, state] = asset.split("-") as [string, string, string, string];
  const isFired = state !== "wet" && state !== "dry";
  return { clay: readClay(shape), dips: readDips(dips), state: isFired ? "fired" : state, heat: 0, seed: isFired ? parseInt(state, DIGITS) : 0 };
}
