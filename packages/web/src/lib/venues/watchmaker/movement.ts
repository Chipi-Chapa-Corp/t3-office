import { seeded } from "../../world/random.ts";

export const SPOTS = ["cannon", "minute", "pinion", "hour"] as const;
export type Spot = (typeof SPOTS)[number];
export type Fitted = Readonly<Record<Spot, number | null>>;
export type Mesh = "loose" | "touching" | "jammed";

export interface Tray {
  readonly seed: number;
  readonly between: number;
  readonly teeth: readonly number[];
}

export const NOTHING_FITTED: Fitted = { cannon: null, minute: null, pinion: null, hour: null };
export const HOURS = 12;
const PARTNER = { cannon: "minute", minute: "cannon", pinion: "hour", hour: "pinion" } as const satisfies Record<Spot, Spot>;
const FEWEST_TEETH = 8;
const BETWEEN = { least: 36, most: 66 } as const;
const PAIRS_IN_A_TRAY = 4;
const DIGITS = 36;
const EMPTY = "-";
const PLAINLY_WRONG = 1.5;

type Pair = readonly [small: number, big: number];

const slowsBy = ([small, big]: Pair) => big / small;
const isNearlyTwelve = (a: Pair, b: Pair) => Math.abs(slowsBy(a) * slowsBy(b) - HOURS) < PLAINLY_WRONG;
const isTwelve = (a: Pair, b: Pair) => a[1] * b[1] === HOURS * a[0] * b[0];

function pairsWithin(between: number): Pair[] {
  return Array.from({ length: Math.ceil(between / 2) - FEWEST_TEETH }, (_, i): Pair => [FEWEST_TEETH + i, between - FEWEST_TEETH - i]);
}

const ANSWERS = Array.from({ length: BETWEEN.most - BETWEEN.least + 1 }, (_, i) => BETWEEN.least + i).flatMap((between) => {
  const pairs = pairsWithin(between);
  return pairs.flatMap((a, i) => pairs.slice(i + 1).flatMap((b) => (isTwelve(a, b) ? [{ between, pairs: [a, b] as const }] : [])));
});

export function layTray(seed: number): Tray {
  const random = seeded(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const { between, pairs } = pick(ANSWERS);
  const laid: Pair[] = [...pairs];
  while (laid.length < PAIRS_IN_A_TRAY) {
    laid.push(pick(pairsWithin(between).filter((pair) => laid.every((other) => other[0] !== pair[0] && !isNearlyTwelve(other, pair)))));
  }
  const teeth = laid.flat();
  for (let last = teeth.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [teeth[last], teeth[other]] = [teeth[other]!, teeth[last]!];
  }
  return { seed, between, teeth };
}

function meshOf({ teeth, between }: Tray, fitted: Fitted, spot: Spot): Mesh {
  const [gear, other] = [fitted[spot], fitted[PARTNER[spot]]];
  if (gear === null || other === null) return "loose";
  const sum = teeth[gear]! + teeth[other]!;
  return sum === between ? "touching" : sum < between ? "loose" : "jammed";
}

export function fit(tray: Tray, fitted: Fitted, spot: Spot, gear: number | null): Fitted | null {
  const lifted = Object.fromEntries(SPOTS.map((each) => [each, gear !== null && fitted[each] === gear ? null : fitted[each]])) as Record<Spot, number | null>;
  const next = { ...lifted, [spot]: gear };
  return meshOf(tray, next, spot) === "jammed" ? null : next;
}

export interface Going {
  readonly side: number;
  readonly hour: number;
  readonly isRight: boolean;
}

export function goingOf(tray: Tray, fitted: Fitted): Going {
  const [cannon, minute, pinion, hour] = SPOTS.map((spot) => (fitted[spot] === null ? 0 : tray.teeth[fitted[spot]]!)) as [number, number, number, number];
  const isDriven = meshOf(tray, fitted, "cannon") === "touching";
  const isHourDriven = isDriven && meshOf(tray, fitted, "hour") === "touching";
  return {
    side: isDriven ? -1 / slowsBy([cannon, minute]) : 0,
    hour: isHourDriven ? 1 / (slowsBy([cannon, minute]) * slowsBy([pinion, hour])) : 0,
    isRight: isHourDriven && minute * hour === HOURS * cannon * pinion,
  };
}

export function writeMovement({ seed }: Tray, fitted: Fitted): string {
  return SPOTS.map((spot) => fitted[spot] ?? EMPTY).join("") + seed.toString(DIGITS);
}

export function readMovement(note: string): { readonly tray: Tray; readonly fitted: Fitted } {
  const fitted = Object.fromEntries(SPOTS.map((spot, i) => [spot, note[i] === EMPTY ? null : Number(note[i])])) as Record<Spot, number | null>;
  return { tray: layTray(parseInt(note.slice(SPOTS.length), DIGITS)), fitted };
}
