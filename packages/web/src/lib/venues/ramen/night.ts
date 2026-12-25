import { Carver } from "../../world/carver.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { LIT } from "../../world/shopJoinery.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import type { Tone } from "../kitchen/song.ts";
import { pluck } from "../kitchen/sounds.ts";
import type { Guest, LiveRoom, Piece, Room } from "../venue.ts";
import { LANTERN } from "./counter.ts";
import { isEaten } from "./meal.ts";
import { isMoonBowl, lineBetween, nightAt, nightSongBetween, readMoons, signsRead, TABLETS, WHOLE, writeMoons } from "./moon.ts";
import { bowlAt, PLACES } from "./places.ts";
import { servedAt } from "./served.ts";

const STARS = 64;
const GOLDEN = 0.618034;
const HANGS: Vec = [0, 2.3, -3.25];
const GROWS = { from: DISH_SCALE, to: 2.7 } as const;
const DUSK = { per: 1.4, signs: 0.7, lamp: 0.86, fire: 0.6 } as const;
const LOOKS_FOR = 2.6;
const BOWS_FOR = 5;
const LOOKING: KeeperPose = { yaw: 0, headYaw: 0, headPitch: 0.1, isWaving: false, right: [-0.3, 0.06, -0.4], left: [-0.3, -0.4] };
const BOWING: KeeperPose = { ...LOOKING, headPitch: 0.75, right: [-0.12, 0.04, -0.2], left: [-0.12, -0.2] };
const NIGHT_BLUE = 0x2c4a86;

export type NightMover = "risen_moon" | `star${number}` | `tablet${number}`;

export const star = (): Carver => {
  const a = new Carver(1390, 0);
  a.lathe([[0, -0.016], [0.0045, -0.004], [0.013, 0], [0.0045, 0.004], [0, 0.016]], [0, 0, 0], 0xfff6d6, 4, LIT);
  return a;
};

function starAt({ halfWidth, back, height }: Room, i: number, clock: number, night: number): Piece {
  const [across, deep] = [(i * GOLDEN + clock * 0.0015) % 1, (i * GOLDEN * GOLDEN + 0.13) % 1];
  const size = Math.max(0.001, Math.min(1, night * 2.4 - i / STARS)) * (1.7 + 0.8 * Math.sin(clock * (1 + (i % 5) * 0.4) + i * 2));
  return { asset: "star", at: [(across * 2 - 1) * (halfWidth - 0.2), height - 0.12 - ((i * 7) % 11) * 0.045, back * (0.06 + deep * 0.88)], turn: clock * 0.4 + i, scale: [size, size, size] };
}

function moonAt([across, up, out]: Vec, night: number): Piece {
  const share = night * night * (3 - 2 * night);
  const size = GROWS.from + (GROWS.to - GROWS.from) * share;
  return { asset: "moon", at: [across + (HANGS[0] - across) * share, up + (HANGS[1] - up) * share, out + (HANGS[2] - out) * share], turn: night * 5, scale: [size, size, size] };
}

export function nightThings(room: Room, tablets: readonly Piece[]): Readonly<Record<NightMover, Piece>> {
  return {
    risen_moon: moonAt(HANGS, 0),
    ...Object.fromEntries(Array.from({ length: STARS }, (_, i) => [`star${i}`, starAt(room, i, 0, 0)] as const)),
    ...Object.fromEntries(tablets.map((tablet, i) => [`tablet${i}`, tablet] as const)),
  };
}

const bowlSpot = (seat: number): Vec => {
  const { across, up, deep } = bowlAt(PLACES[seat]!);
  return [across, up + 0.07, -deep];
};

interface Lamp {
  readonly strength: number;
}

export function nightfall(
  { room, notes, move, show, signal, shine, play, direct }: LiveRoom<NightMover | `lantern${number}`>,
  { lanterns, tablets, keeper, lamps }: { readonly lanterns: number; readonly tablets: readonly Piece[]; readonly keeper: Vec; readonly lamps: readonly [Lamp, Lamp] },
): (guests: readonly Guest[], clock: number, dt: number) => void {
  const heard = new Map<string, { readonly at: number; readonly until: number }>();
  const lit: number[] = [];
  let [dusk, turnedOver] = [0, 0];

  function sing(name: string, at: number, seconds: number, [across, , out]: Vec, song: (before: number, now: number) => readonly Tone[]): void {
    const last = heard.get(name);
    heard.set(name, { at, until: seconds });
    if (last) for (const { hertz, isLow } of song(last.at === at ? last.until : -1, seconds)) play(pluck(hertz, isLow), [across, 1.4, out]);
  }

  function attend(seat: number, clock: number): number {
    const { meal, seconds } = servedAt(notes, seat, clock);
    const read = meal && !isEaten(meal) ? signsRead(meal) : 0;
    if (!meal || read === 0 || meal.mouthfuls > 0) return read;
    const [across, , out] = bowlSpot(seat);
    const yaw = Math.atan2(across - keeper[0], out - keeper[2]);
    if (isMoonBowl(meal) && seconds > 0.8 && seconds < BOWS_FOR) direct(keeper, { ...BOWING, yaw });
    else if (seconds < LOOKS_FOR) direct(keeper, { ...LOOKING, yaw });
    return read;
  }

  return (guests, clock, dt) => {
    for (const seat of PLACES.keys()) {
      const { at, meal, seconds } = servedAt(notes, seat, clock);
      const read = meal && meal.mouthfuls === 0 ? signsRead(meal) : 0;
      sing(`bowl${seat}`, at, seconds, bowlSpot(seat), (before, now) => lineBetween(read, before, now));
    }
    const told = notes.read("moons");
    const { count, seat: eaten } = told ? readMoons(told.work) : { count: 0, seat: 0 };
    const seconds = told ? Math.max(0, clock - told.at / 1000) : Infinity;
    const night = nightAt(seconds);
    sing("moons", told?.at ?? 0, seconds, HANGS, nightSongBetween);
    const seated = guests.flatMap(({ seat }) => (seat === null ? [] : [Number(seat.split("-")[1]) - 1]));
    const read = night > 0 ? WHOLE : Math.max(0, ...seated.map((seat) => attend(seat, clock)));
    const wanted = night > 0 ? 1 : (read / WHOLE) * DUSK.signs;
    dusk += (wanted - dusk) * (1 - Math.exp(-dt * DUSK.per));
    shine(0, lamps[0].strength * (1 - DUSK.lamp * dusk));
    shine(1, lamps[1].strength * (1 - DUSK.fire * dusk));
    for (let i = 0; i < lanterns; i += 1) {
      const state = i < (read / WHOLE) * lanterns ? LANTERN.moon : LANTERN.warm;
      if (lit[i] !== state) signal(`lantern${i}`, 0xffffff, state);
      lit[i] = state;
    }

    show("risen_moon", night > 0);
    move("risen_moon", moonAt(bowlSpot(eaten), night));
    for (let i = 0; i < STARS; i += 1) {
      show(`star${i}`, night > 0);
      if (night > 0) move(`star${i}`, starAt(room, i, clock, night));
    }
    if (count === turnedOver) return;
    turnedOver = count;
    for (const [i, tablet] of tablets.entries()) if (i < count) move(`tablet${i}`, { ...tablet, tint: NIGHT_BLUE });
  };
}

export function oneMoreMoon({ notes }: Pick<LiveRoom, "notes">, seat: number): void {
  const told = notes.read("moons");
  notes.write("moons", writeMoons({ count: Math.min(TABLETS, (told ? readMoons(told.work).count : 0) + 1), seat }));
}
