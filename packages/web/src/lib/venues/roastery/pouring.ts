import * as THREE from "three";
import { blend, type Vec } from "../../world/sculptor.ts";
import { Easing, reachFor } from "../kitchen/reach.ts";
import { bubble, slurp } from "../kitchen/sounds.ts";
import { type Source, steam, type Wisp } from "../kitchen/steam.ts";
import type { Guest, LiveRoom, Piece, SeatKey } from "../venue.ts";
import { type Cup, cupIn, fullness, next, SIPS, TIMES, writeCup } from "./cup.ts";
import { DRIPPER, dripperAt, PLACES, QUARTER } from "./places.ts";
import { batchIn, colorOf, dropOf, finishedDegree } from "./roast.ts";

const SMALL: Vec = [0.25, 0.25, 0.25];
const WATER = 0xe4f0f0;
const TEA = 0x9c4a1c;
const CHINA = [0xf1e9da, 0x9fb8ae, 0xd9a07a, 0x7d93a8] as const;
const KETTLE = { rests: 0.27, spout: [0.168, 0.13], handle: [0.112, 0.085], leans: 0.34, comes: 0.5 } as const;
const SWIRL = { radius: 0.02, fast: 5.2 } as const;
const [CUP_UP, TIP_UP, DRIP_FROM] = [0.02, 0.262, 0.111];
const INSIDE = { low: 0.012, high: 0.062, narrow: 0.76 } as const;
const BLOOM = { fresh: 2.6, stale: 1.2, freshFor: 1800, for: 7 } as const;
const STEAMS_FOR = 150;

export type PourMover = `kettle${number}` | `stream${number}` | `grounds${number}` | `cup${number}` | `coffee${number}` | Wisp;
export const STOOL_KEYS: readonly SeatKey[] = [{ code: "Space", label: "Space", verb: "Pour, then sip" }];

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
const mixed = (from: Vec, to: Vec, share: number): Vec => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share];
const over = ([across, up, out]: Vec, by: number): Vec => [across, up + by, out];
const coffeeOf = ({ degree }: Cup): number => blend(TEA, blend(colorOf(degree), 0x120906, 0.55), Math.min(1, 0.25 + degree * 0.6));

interface Pouring {
  readonly at: Vec;
  readonly pitch: number;
  readonly tip: Vec;
}

function kettleAt(seat: number, seconds: number): Pouring {
  const [across, up, out] = dripperAt(seat);
  const share = seconds < TIMES.pours ? ease(seconds / KETTLE.comes) * ease((TIMES.pours - seconds) / KETTLE.comes) : 0;
  const radius = SWIRL.radius * (0.35 + 0.65 * Math.abs(Math.sin(seconds * 1.3)));
  const tip: Vec = [across + Math.cos(seconds * SWIRL.fast) * radius, up + TIP_UP, out + Math.sin(seconds * SWIRL.fast) * radius];
  const pitch = KETTLE.leans * share;
  const [ahead, high] = KETTLE.spout;
  const pours: Vec = [tip[0], tip[1] - high * Math.cos(pitch) + ahead * Math.sin(pitch), tip[2] + high * Math.sin(pitch) + ahead * Math.cos(pitch)];
  return { at: over(mixed([across, up, out + KETTLE.rests], pours, share), 0.05 * Math.sin(Math.PI * share)), pitch, tip };
}
function handleOf({ at: [across, up, out], pitch }: Pouring): Vec {
  const [behind, high] = KETTLE.handle;
  return [across, up + high * Math.cos(pitch) + behind * Math.sin(pitch), out - high * Math.sin(pitch) + behind * Math.cos(pitch)];
}
const kettlePiece = ({ at, pitch }: Pouring): Piece => ({ asset: "gooseneck", at, turn: Math.PI, pitch, scale: SMALL });
const trickle = (from: Vec, to: number, thin: number, tint: number): Piece => ({ asset: "trickle", at: [from[0], to, from[2]], tint, scale: [thin, 0.25 * Math.max(0.01, from[1] - to), thin] });
const groundsAt = (seat: number, tint: number, swollen: number): Piece => ({ asset: "grounds", at: over(dripperAt(seat), DRIPPER.bed), tint, scale: [0.25, 0.25 * swollen, 0.25] });
const cupPiece = (seat: number, at: Vec, pitch: number): Piece => ({ asset: "coffee_cup", at, turn: -QUARTER, pitch, tint: CHINA[seat]!, scale: SMALL });
function coffeePiece([across, up, out]: Vec, pitch: number, full: number, tint: number): Piece {
  const high = INSIDE.low + (INSIDE.high - INSIDE.low) * full;
  const wide = 0.25 * (INSIDE.narrow + (1 - INSIDE.narrow) * Math.min(1, full * 2.2));
  return { asset: "coffee", at: [across - Math.sin(pitch) * high, up + Math.cos(pitch) * high, out], turn: -QUARTER, pitch, tint, scale: [wide, 0.25, wide] };
}

const cupHome = (seat: number): Vec => over(dripperAt(seat), CUP_UP);
export const OVER_CUPS: readonly Source[] = PLACES.flatMap((_, seat) => [0, 1].map(() => ({ at: over(dripperAt(seat), 0.23), size: 0.5, reach: 0.03 }) as const));

export const coffees = (): Readonly<Record<Exclude<PourMover, Wisp>, Piece>> =>
  Object.fromEntries(PLACES.flatMap((_, seat) => {
    const [across, up, out] = dripperAt(seat);
    return [
      [`kettle${seat}`, kettlePiece(kettleAt(seat, Infinity))],
      [`stream${seat}`, trickle([across, up + TIP_UP, out], up + DRIPPER.bed, 0.25, WATER)],
      [`grounds${seat}`, groundsAt(seat, colorOf(1), 1)],
      [`cup${seat}`, cupPiece(seat, cupHome(seat), 0)],
      [`coffee${seat}`, coffeePiece(cupHome(seat), 0, 1, colorOf(1))],
    ] as const;
  })) as Record<Exclude<PourMover, Wisp>, Piece>;

export function pour({ notes, move, show, play, bend, inRoom, inWorld }: LiveRoom<PourMover>, firstWisp: number): (clock: number, dt: number, guests: readonly Guest[], pressed: (code: string) => boolean) => void {
  const easing = new Easing();
  const heard = new Map<number, number>();
  const seatOf = ({ seat }: Guest): number | null => (seat?.startsWith("stool-") ? Number(seat.split("-")[1]) - 1 : null);
  const place = (name: PourMover, piece: Piece | null) => {
    show(name, piece !== null);
    if (piece) move(name, piece);
  };
  const look = (seat: number, clock: number) => {
    const bench = notes.read(`cup${seat}`);
    return { cup: cupIn(bench, seat), seconds: bench ? Math.max(0, clock - bench.at / 1000) : Infinity, at: bench?.at ?? 0 };
  };

  function draw(seat: number, clock: number, hasDrinker: boolean): void {
    const { cup, seconds, at } = look(seat, clock);
    const batch = batchIn(notes.read("batch"));
    const isBrewing = cup !== null && cup.sips === 0;
    const isPouring = isBrewing && seconds < TIMES.pours;
    const kettle = kettleAt(seat, isBrewing ? seconds : Infinity);
    move(`kettle${seat}`, kettlePiece(kettle));
    const bed = dripperAt(seat)[1] + DRIPPER.bed;
    const isFlowing = isPouring && seconds > KETTLE.comes * 0.8 && seconds < TIMES.pours - KETTLE.comes * 0.8;
    const full = cup ? fullness(cup, seconds) : 0;
    const home = cupHome(seat);
    const isDraining = isBrewing && !isFlowing && seconds > KETTLE.comes && seconds < TIMES.drains;
    const surface = home[1] + INSIDE.low + (INSIDE.high - INSIDE.low) * full;
    place(`stream${seat}`, isFlowing ? trickle(kettle.tip, bed, 0.25, WATER) : isDraining ? trickle(over(dripperAt(seat), DRIP_FROM), surface, 0.17, coffeeOf(cup)) : null);
    const roasted = dropOf(batch, clock);
    const isFresh = roasted !== null && batch.since > 0 && clock - batch.since < BLOOM.freshFor;
    const swells = cup?.pours === 1 && isBrewing ? Math.sin(Math.PI * Math.min(1, seconds / BLOOM.for)) * (isFresh ? BLOOM.fresh : BLOOM.stale) : 0;
    move(`grounds${seat}`, groundsAt(seat, blend(colorOf(cup?.degree ?? finishedDegree(batch, clock)), 0x1a0d07, isBrewing ? 0.35 : 0), 1 + swells));
    if (!(cup && cup.sips > 0 && seconds < TIMES.sips && hasDrinker)) {
      move(`cup${seat}`, cupPiece(seat, home, 0));
      place(`coffee${seat}`, cup && full > 0.01 ? coffeePiece(home, 0, full, coffeeOf(cup)) : null);
    }
    if (heard.has(seat) && heard.get(seat) !== at && cup) play(cup.sips > 0 ? slurp : bubble, home);
    heard.set(seat, at);
    if (isFlowing && Math.random() < 0.08) play(bubble, home);
  }

  function serve(guest: Guest, seat: number, clock: number, dt: number): void {
    const { cup, seconds } = look(seat, clock);
    if (!cup) return;
    const isPouring = cup.sips === 0 && seconds < TIMES.pours;
    const isSipping = cup.sips > 0 && seconds < TIMES.sips;
    const share = easing.towards(guest.id, isPouring || isSipping ? 1 : 0, dt);
    if (share < 0.01) return;
    bend(guest, ({ mouth }, bearer) => {
      if (!isSipping) return reachFor(inWorld, bearer, 1, handleOf(kettleAt(seat, isPouring ? seconds : Infinity)), share, 0.85);
      const lifted = ease(seconds / (TIMES.sips * 0.36)) * ease((TIMES.sips - seconds) / (TIMES.sips * 0.36));
      const [across, up, out] = inRoom(mouth.getWorldPosition(new THREE.Vector3()));
      const home = cupHome(seat);
      const lips: Vec = [across + 0.052, up - 0.062, out];
      const drawnOut = ease(lifted * 1.6);
      const at: Vec = [home[0] + (lips[0] - home[0]) * drawnOut, home[1] + (lips[1] - home[1]) * lifted ** 1.5, home[2] + (lips[2] - home[2]) * lifted];
      const pitch = 0.55 * ease(lifted * 3 - 2);
      move(`cup${seat}`, cupPiece(seat, at, pitch));
      const full = fullness(cup, seconds);
      place(`coffee${seat}`, full > 0.01 ? coffeePiece(at, pitch, full, coffeeOf(cup)) : null);
      reachFor(inWorld, bearer, 1, [at[0], at[1] + 0.042, at[2] + 0.062], share, 0.9);
    });
  }

  return (clock, dt, guests, pressed) => {
    const seated = guests.flatMap((guest) => {
      const seat = seatOf(guest);
      return seat === null ? [] : [{ guest, seat }];
    });
    const you = seated.find(({ guest }) => guest.isYou);
    if (you && pressed("Space")) {
      const { cup, seconds } = look(you.seat, clock);
      const served = next(cup, seconds, finishedDegree(batchIn(notes.read("batch")), clock));
      if (served) notes.write(`cup${you.seat}`, writeCup(served));
    }
    for (const seat of PLACES.keys()) draw(seat, clock, seated.some((one) => one.seat === seat));
    for (const { guest, seat } of seated) serve(guest, seat, clock, dt);
    for (const [i, [, piece]] of steam(OVER_CUPS, clock).entries()) {
      const { cup, seconds } = look(i >> 1, clock);
      place(`steam${firstWisp + i}`, cup && cup.sips < SIPS && (seconds < STEAMS_FOR || seconds === Infinity) ? piece : null);
    }
  };
}
