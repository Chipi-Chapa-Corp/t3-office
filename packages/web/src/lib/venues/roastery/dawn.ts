import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { type Song, tonesBetween } from "../kitchen/song.ts";
import { pluck, scrape } from "../kitchen/sounds.ts";
import { stand } from "../kitchen/stand.ts";
import type { LiveRoom, Piece, Room } from "../venue.ts";
import { KEEPER, OUTLOOK, SLAT } from "./places.ts";
import { SKY } from "./valley.ts";

const LASTS = 96;
const OPENS = { from: 1.2, for: 4.5 } as const;
const CLOSES = { for: 4 } as const;
const RISES = { from: 6, for: 40 } as const;
const SINGS = { from: 5.5, for: 82 } as const;
export const SPROUTS = 9;
const MISTS = 4;
const REMEMBERS: KeeperPose = { yaw: 0, headYaw: 0, headPitch: -0.06, isWaving: false, right: [-0.72, -0.42, -1.95], left: [-0.05, -0.12] };

const _ = null;
const HOME: Song = {
  root: 146.83,
  beat: 0.34,
  bar: 6,
  bass: [-12, -5, -8, -3, -7, -12, -5, -12],
  steps: [12, _, 7, 4, _, 7, 14, _, 11, 7, _, 11, 16, _, 12, 7, 4, 7, 14, 12, 9, 5, _, 9, 17, _, 16, 12, 9, 5, 16, _, 12, 7, 4, _, 14, 11, 7, 11, 14, 17, 16, _, _, 12, 7, 4],
};

export type DawnMover = `slat${number}` | `sprout${number}` | `mist${number}` | "slat_handle" | "sky" | "sun";

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};

export interface Dawn {
  readonly count: number;
  readonly since: number;
}

export const openness = (seconds: number): number => Math.min(ease((seconds - OPENS.from) / OPENS.for), ease((LASTS - seconds) / CLOSES.for));
const sunrise = (seconds: number): number => ease((seconds - RISES.from) / RISES.for);

const rollerUp = OUTLOOK.high + 0.03;
function slatAt(i: number, open: number): Piece | null {
  const up = OUTLOOK.low + (i + 0.5) * SLAT + open * (OUTLOOK.high - OUTLOOK.low);
  return up > rollerUp + SLAT / 2 ? null : stand("slat", 0, OUTLOOK.deep - 0.005, up);
}
const handleAt = (open: number): Piece => stand("slat_handle", 0, OUTLOOK.deep - 0.02, OUTLOOK.low + 0.03 + open * (OUTLOOK.high - OUTLOOK.low), 0, { scale: [0.25, 0.25, 0.25] });
const skyAt = (risen: number): Piece => stand("sky", 0, OUTLOOK.deep + 1.16, OUTLOOK.high + 0.03 - SKY.height + SKY.travels * (1 - risen));
const sunAt = (risen: number): Piece => stand("sun", 0.95, OUTLOOK.deep + 1.12, 1.02 + 0.78 * risen);
const mistAt = (i: number, clock: number): Piece => {
  const [pace, deep, up] = [0.012 + i * 0.004, 0.62 + (i % 2) * 0.12, 1.02 + ((i * 7) % 4) * 0.05];
  const across = ((clock * pace + i * 0.27) % 1) * 5 - 2.5;
  return stand("mist", across, OUTLOOK.deep + deep, up, 0, { scale: [0.36, 0.25, 0.25] });
};
const sproutAt = (i: number): Piece => stand("sprout", ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3), OUTLOOK.deep - 0.09, OUTLOOK.low, i * 1.7, { scale: [0.25, 0.25, 0.25] });

export const outlook = (): Readonly<Record<DawnMover, Piece>> => ({
  ...(Object.fromEntries(Array.from({ length: OUTLOOK.slats }, (_, i) => [`slat${i}`, slatAt(i, 0)!])) as Record<`slat${number}`, Piece>),
  ...(Object.fromEntries(Array.from({ length: SPROUTS }, (_, i) => [`sprout${i}`, sproutAt(i)])) as Record<`sprout${number}`, Piece>),
  ...(Object.fromEntries(Array.from({ length: MISTS }, (_, i) => [`mist${i}`, mistAt(i, 0)])) as Record<`mist${number}`, Piece>),
  slat_handle: handleAt(0),
  sky: skyAt(0),
  sun: sunAt(0),
});

export function outlookLights({ back, front, halfWidth }: Room, lamp: { readonly color: number; readonly strength: number; readonly reach: number }) {
  const [hall, stage] = [{ x0: -halfWidth, x1: halfWidth, z0: -OUTLOOK.deep, z1: front }, { x0: -halfWidth, x1: halfWidth, z0: back, z1: -OUTLOOK.deep }];
  return {
    lamp: { ...lamp, within: hall },
    valley: { color: 0xffc79a, strength: 0, reach: 5, at: [0.9, 1.95, -OUTLOOK.deep - 0.35] as Vec, within: stage },
    glow: { color: 0xffa36b, strength: 0, reach: 7, at: [0.3, 1.5, -OUTLOOK.deep + 0.45] as Vec, within: hall },
  };
}

export function readDawn({ notes }: Pick<LiveRoom, "notes">): Dawn | null {
  const bench = notes.read("dawn");
  return bench && { count: Number(bench.work), since: bench.at / 1000 };
}

export function dawnOver(live: LiveRoom<DawnMover>, lights: { readonly valley: number; readonly glow: number }): (clock: number) => number {
  const { notes, move, show, shine, play, direct } = live;
  let last: { readonly since: number; readonly until: number } | null = null;
  const place = (name: DawnMover, piece: Piece | null) => {
    show(name, piece !== null);
    if (piece) move(name, piece);
  };
  return (clock) => {
    const dawn = readDawn({ notes });
    const seconds = dawn ? clock - dawn.since : Infinity;
    const [open, risen] = [openness(seconds), sunrise(seconds)];
    for (let i = 0; i < OUTLOOK.slats; i += 1) place(`slat${i}`, slatAt(i, open));
    place("slat_handle", handleAt(Math.min(open, 0.99)));
    const isSeen = open > 0;
    place("sky", isSeen ? skyAt(risen) : null);
    place("sun", isSeen ? sunAt(risen) : null);
    for (let i = 0; i < MISTS; i += 1) place(`mist${i}`, isSeen ? mistAt(i, clock) : null);
    for (let i = 0; i < SPROUTS; i += 1) show(`sprout${i}`, i < (dawn?.count ?? 0));
    shine(lights.valley, open * (0.7 + 2.6 * risen));
    shine(lights.glow, open * (0.25 + 1.9 * risen));
    if (!dawn || seconds > LASTS) return 0;
    const [heard, spot]: readonly [number, Vec] = [last?.since === dawn.since ? last.until : seconds, [0, 1.4, -OUTLOOK.deep]];
    if (last && last.since !== dawn.since) play(scrape, spot);
    for (const { hertz, isLow } of tonesBetween(HOME, heard - SINGS.from, seconds - SINGS.from, SINGS.for)) play(pluck(hertz, isLow), spot);
    last = { since: dawn.since, until: seconds };
    if (open > 0.05) direct(KEEPER, { ...REMEMBERS, yaw: -2.78 });
    return open;
  };
}
