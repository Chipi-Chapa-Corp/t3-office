import type { Look, Made } from "../../things/thing.ts";
import type { PackedGeometry } from "../../world/kitFormat.ts";
import { type Clay, readClay, RINGS, writeClay } from "./clay.ts";
import { GLAZES } from "./glazes.ts";
import { type Dip, type Pot, turnPot } from "./pot.ts";
import { readName, signPot, writeName } from "./signature.ts";

const DIGITS = 36;
const SHAPE = RINGS + 1;
const DIP = 3;
const SEED = 2;
export const SEEDS = DIGITS ** SEED;
const DRY_AFTER = 20_000;
export const FIRING = 24_000;
export const POT = "pot";
const [THROWN, DIPPED, FIRED] = ["c", "g", "f"] as const;
const THE_HOUSE = writeName("Pottery");

const digit = (share: number) => Math.round(share * (DIGITS - 1)).toString(DIGITS);
const share = (text: string) => parseInt(text, DIGITS) / (DIGITS - 1);
const writeSeed = (seed: number) => seed.toString(DIGITS).padStart(SEED, "0");
const writeDip = ({ glaze, from, to }: Dip): string => `${glaze}${digit(from)}${digit(to)}`;

function readDips(text: string): Dip[] {
  return Array.from({ length: text.length / DIP }, (_, i) => text.slice(i * DIP, (i + 1) * DIP)).map(([glaze, from, to]) => ({ glaze: Number(glaze), from: share(from!), to: share(to!) }));
}

const shapeIn = (id: string) => id.slice(POT.length + 1, POT.length + 1 + SHAPE);
const seedIn = (id: string) => id.slice(-SEED);
const firedIn = (made: Made) => made.find(({ what }) => what.startsWith(FIRED));
const glazedTo = (fired: string) => FIRED.length + 1 + Number(fired[FIRED.length]) * DIP;

function dipsIn(made: Made): string {
  const fired = firedIn(made)?.what;
  return fired ? fired.slice(FIRED.length + 1, glazedTo(fired)) : made.flatMap(({ what }) => (what.startsWith(DIPPED) ? [what.slice(DIPPED.length)] : [])).join("");
}

function makerIn(made: Made): string {
  const fired = firedIn(made)?.what;
  return fired ? fired.slice(glazedTo(fired)) : made[0]!.what.slice(THROWN.length);
}

export const namePot = (clay: Clay, seed: number): string => `${POT}:${writeClay(clay)}-${writeSeed(seed)}`;
export const seedOf = (id: string): number => parseInt(seedIn(id), DIGITS);
export const clayIn = (id: string): Clay => readClay(shapeIn(id));
export const dipsOf = (made: Made): Dip[] => readDips(dipsIn(made));
export const isRaw = (made: Made): boolean => made.length > 0 && !firedIn(made);
export const noteThrown = (maker: string): string => `${THROWN}${writeName(maker)}`;
export const noteDipped = (dip: Dip): string => `${DIPPED}${writeDip(dip)}`;
export const noteFired = (made: Made): string => `${FIRED}${dipsOf(made).length}${dipsIn(made)}${makerIn(made)}`;
export const titleOfPot = (made: Made): string => (made.length > 0 && makerIn(made) ? `${readName(makerIn(made))}'s pot` : "Pot");

function housesOwn(seed: number): string {
  const over = { glaze: (seed * 5 + 2) % GLAZES.length, from: 0.62, to: 1 };
  return [{ glaze: seed % GLAZES.length, from: 0, to: 1 }, ...(seed % 2 ? [over] : [])].map(writeDip).join("");
}

export function lookOfPot(id: string, made: Made, now: number): Look {
  const [[thrown], fired] = [made, firedIn(made)];
  const maker = thrown ? makerIn(made) : THE_HOUSE;
  const look = (dips: string, state: string, changesAt = Infinity): Look => ({ asset: [POT, shapeIn(id), dips, state, maker].join("-"), changesAt });
  if (!thrown) return look(housesOwn(seedOf(id)), seedIn(id));
  const dips = dipsIn(made);
  if (fired) return now < fired.at + FIRING ? look(dips, "dry", fired.at + FIRING) : look(dips, seedIn(id));
  return dips === "" && now < thrown.at + DRY_AFTER ? look(dips, "wet", thrown.at + DRY_AFTER) : look(dips, "dry");
}

export function potOf(asset: string): Pot {
  const [, shape, dips, state] = asset.split("-") as [string, string, string, string];
  const isFired = state !== "wet" && state !== "dry";
  return { clay: readClay(shape), dips: readDips(dips), state: isFired ? "fired" : state, heat: 0, seed: isFired ? parseInt(state, DIGITS) : 0 };
}

export const carvePot = (asset: string): PackedGeometry => {
  const pot = potOf(asset);
  return signPot(turnPot(pot), pot, readName(asset.slice(asset.lastIndexOf("-") + 1)));
};
