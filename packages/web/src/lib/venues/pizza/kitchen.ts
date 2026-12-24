import { type ArmPose, poseArm } from "../../people/armPose.ts";
import type { KeeperPose } from "../../world/keeper.ts";
import type { Vec } from "../../world/sculptor.ts";
import { CHEER } from "../kitchen/cheer.ts";
import { crunch, pluck, scrape, slap, swish } from "../kitchen/sounds.ts";
import { type Source, steam, type Wisp } from "../kitchen/steam.ts";
import type { Guest, LiveRoom, Moment, Piece, Ring, Room, Running, SeatKey } from "../venue.ts";
import { ballAt, discAt, drawSlices, FEAST_LAYERS, feastSlices, flameAt, groundOf, heldAt, layerAt, LAYERS, peelUnder, sizeOf, TIMES } from "./drawing.ts";
import { catchTone, danceBetween, feastAt, isDancing, readFeast, TALLIES, writeFeast } from "./feast.ts";
import { after, BALL, catchAt, FULL, HUGE, isPerfect, make, type Move, type Pie, readPie, SLICES, type Topping, TOPPING_NAMES, writePie } from "./pie.ts";
import { BOARDS, byDistance, PLACES } from "./places.ts";

const FLAMES = 7;
const CHOICES: readonly Move[] = [...TOPPING_NAMES, "oven"];
const MOUTH_UP = { standing: 1.42, sitting: 1.14 } as const;
const CLOSEST_TO_TABLES = 2;
const FIRE = 2;
const ARMS_QUICK = 12;
const PARTS = SLICES * LAYERS.length;
const ALOFT = { on: "spine", elbowOut: 0.3, palm: [0, 1, 0], fold: 0.15, thumb: 0 } as const;
const TAKES: ArmPose = { on: "head", at: [0.06, -0.03, 0.2], elbowOut: 0.35, palm: null, fold: 0.5, thumb: 0 };

export type OnTable = `table${number}`;
export type Mover = OnTable | `slice${number}` | `ball${number}` | `disc${number}` | `choice${number}` | `flame${number}` | `feast${number}` | `tally${number}` | "peel" | "offered_peel" | Wisp;

export const MARBLE_KEYS: readonly SeatKey[] = [
  { code: "KeyA", label: "A", verb: "Back" },
  { code: "KeyD", label: "D", verb: "Next" },
  { code: "KeyF", label: "F", verb: "Put on" },
  { code: "Space", label: "Space", verb: "Throw, catch, eat" },
];
export const OVEN_KEYS: readonly SeatKey[] = [
  { code: "KeyA", label: "A", verb: "Back" },
  { code: "KeyD", label: "D", verb: "Next" },
  { code: "KeyF", label: "F", verb: "Turn" },
  { code: "Space", label: "Space", verb: "Take out" },
];

export const TABLE_KEYS: readonly SeatKey[] = [{ code: "Space", label: "Space", verb: "Eat" }];

const baked = (seconds: number, uneven: number): Pie => ({ ...BALL, phase: "board", size: FULL, baked: seconds, uneven });
const HOUSE: readonly Pie[] = [
  { ...baked(16.5, 0), toppings: ["sauce", "cheese", "basil"] },
  { ...BALL, size: 2 },
  BALL,
  { ...BALL, size: FULL, toppings: ["sauce", "cheese", "salami"] },
  { ...baked(16, 1.5), toppings: ["sauce", "cheese", "salami", "mushrooms", "olives"], eaten: 2 },
];
const isHeld = ({ phase, size }: Pie): boolean => phase === "air" || (phase === "dough" && size > FULL);
const isDining = ({ seat }: Guest): boolean => seat !== null && seat.startsWith("dining_bench-");
const HOT: readonly Source[] = BOARDS.flatMap(({ at: [x, y, z] }) => [0, 1].map(() => ({ at: [x, y + 0.03, z], size: 0.55, reach: 0.08 }) as const));
const NOTHING_HUGE = feastAt({ count: 0, eaten: 0, since: -Infinity }, 0, Infinity);

export interface Counter {
  readonly table: readonly Piece[];
  readonly tallies: readonly Piece[];
}

export function equipment(room: Room, { table, tallies }: Counter): Readonly<Record<Mover, Piece>> {
  const nothing = layerAt("crust", BALL, 0, BOARDS[0]!, 1);
  const named = <Name extends string>(name: Name, pieces: readonly (Piece | null)[]) => Object.fromEntries(pieces.map((piece, i) => [`${name}${i}`, piece ?? nothing])) as Record<`${Name}${number}`, Piece>;
  return {
    ...named("table", table),
    ...named("tally", tallies),
    ...named("slice", HOUSE.flatMap((pie, place) => drawSlices({ room, place, now: pie, seconds: Infinity, eater: null }))),
    ...named("ball", PLACES.map((_, place) => ballAt(place))),
    ...named("disc", PLACES.map((_, place) => discAt(place, 0, 0))),
    ...named("choice", Array.from({ length: SLICES }, () => nothing)),
    ...named("flame", Array.from({ length: FLAMES }, (_, i) => flameAt(room, i, 0, 0))),
    ...named("feast", Array.from({ length: SLICES * FEAST_LAYERS.length }, () => nothing)),
    peel: peelUnder(BOARDS[0]!.at, 0),
    offered_peel: peelUnder(BOARDS[0]!.at, 0),
    ...Object.fromEntries(steam(HOT, 0)),
  };
}

export function cook({ room, notes, move, show, play, bend, direct, shine }: LiveRoom<Mover>, keeper: Vec, { table }: Counter): Running {
  const heard = new Map<number, number>();
  const raised = new Map<string, number>();
  let heldBefore: ReadonlySet<string> = new Set();
  let danced: { readonly since: number; readonly until: number; readonly bitten: number } | null = null;
  let [chosen, tended, cheeredAt, clearedBefore] = [0, 0, -Infinity, 0];

  const look = (place: number, clock: number) => {
    const bench = notes.read(`pie${place}`);
    const note = bench ? readPie(bench) : HOUSE[place]!;
    const seconds = bench ? Math.max(0, clock - bench.at / 1000) : Infinity;
    return { note, seconds, now: bench ? after(note, seconds) : note, by: bench?.by ?? null, at: bench?.at ?? 0 };
  };
  const lookAtFeast = (clock: number) => {
    const bench = notes.read("feast");
    if (!bench) return { feast: null, sinceBite: Infinity, by: null, at: 0, ...NOTHING_HUGE };
    const [feast, sinceBite] = [readFeast(bench.work), clock - bench.at / 1000];
    return { feast, sinceBite: feast.eaten > 0 ? sinceBite : Infinity, by: bench.by, at: bench.at, ...feastAt(feast, clock, sinceBite) };
  };
  const put = (place: number, clock: number, what: Move): boolean => {
    const made = make(look(place, clock).now, what);
    if (!made) return false;
    const isHuge = made.size === HUGE;
    notes.write(`pie${place}`, writePie(isHuge ? BALL : made));
    if (isHuge) notes.write("feast", writeFeast({ count: (lookAtFeast(clock).feast?.count ?? 0) + 1, eaten: 0, since: clock }));
    return true;
  };
  const place = (name: Mover, piece: Piece | null) => {
    show(name, piece !== null);
    if (piece) move(name, piece);
  };
  const mouthOf = (guests: readonly Guest[], by: string | null): Vec | null => {
    const guest = guests.find(({ id }) => id === by);
    return guest ? [guest.at[0], isDining(guest) ? MOUTH_UP.sitting : MOUTH_UP.standing, guest.at[2]] : null;
  };

  function draw(which: number, clock: number, guests: readonly Guest[], isCleared: boolean): void {
    const { now, seconds, by } = look(which, clock);
    const eater = now.eaten > 0 ? mouthOf(guests, by) : null;
    for (const [i, piece] of drawSlices({ room, place: which, now, seconds, eater }).entries()) place(`slice${which * PARTS + i}`, isCleared ? null : piece);
    place(`ball${which}`, now.phase === "dough" && now.size === 0 && !isCleared ? ballAt(which) : null);
    place(`disc${which}`, !isCleared && isHeld(now) ? discAt(which, now.size, now.phase === "air" ? seconds : 0) : null);
  }

  function hear(which: number, clock: number): void {
    const { note, at } = look(which, clock);
    const known = heard.get(which);
    heard.set(which, at);
    if (known === undefined || known === at) return;
    const rings: Readonly<Record<Pie["phase"], Ring>> = { air: swish, dough: note.size > FULL ? pluck(catchTone(note.size), false) : slap, oven: scrape, board: note.eaten > 0 ? crunch : scrape };
    play(rings[note.phase], BOARDS[which]!.at);
    if (note.phase === "board" && note.eaten === 0 && isPerfect(note)) cheeredAt = clock;
  }

  function carry(clock: number): void {
    const slid = BOARDS.flatMap((_, i) => {
      const { now, seconds } = look(i, clock);
      const isNearOven = now.phase === "oven" ? now.side > 0 && now.baked < TIMES.slides && seconds > TIMES.slides * 0.45 : now.phase === "board" && now.eaten === 0 && seconds < TIMES.slides * 0.5;
      return isNearOven ? [peelUnder(groundOf({ room, place: i, now, seconds, eater: null }).at, 0)] : [];
    });
    place("peel", slid[0] ?? null);
  }

  function serveFeast(clock: number, guests: readonly Guest[]): void {
    const { feast, sinceBite, by, cleared, roar, ...rest } = lookAtFeast(clock);
    const seconds = feast ? clock - feast.since : Infinity;
    const eaten = feast?.eaten ?? 0;
    for (const [i, piece] of feastSlices({ ...rest, cleared, roar }, eaten, sinceBite, mouthOf(guests, by)).entries()) place(`feast${i}`, piece);
    if (cleared !== clearedBefore) for (const [i, piece] of table.entries()) {
      const size = 1 - cleared;
      const [x, y, z] = piece.scale ?? [1, 1, 1];
      place(`table${i}`, size < 0.02 ? null : { ...piece, scale: [x * size, y * size, z * size] });
    }
    clearedBefore = cleared;
    for (let i = 0; i < TALLIES; i += 1) show(`tally${i}`, i < (feast?.count ?? 0));
    for (let i = 0; i < FLAMES; i += 1) move(`flame${i}`, flameAt(room, i, clock, roar));
    shine(1, FIRE * (1 + 1.6 * roar) + 0.3 * Math.sin(clock * 9) + 0.2 * Math.sin(clock * 23));
    if (!feast) return;
    if (danced?.since === feast.since) {
      if (eaten > danced.bitten) play(crunch, BOARDS[0]!.at);
      for (const { hertz, isLow } of danceBetween(danced.until, seconds)) play(pluck(hertz, isLow), keeper);
    }
    danced = { since: feast.since, until: seconds, bitten: eaten };
    if (isDancing(seconds)) direct(keeper, dancing(clock));
  }

  function dancing(clock: number): KeeperPose {
    const [swing, step] = [Math.sin(clock * 6.16), Math.sin(clock * 3.08)];
    return { yaw: step * 0.6, headYaw: -step * 0.3, headPitch: -0.08, isWaving: false, right: [-1.6 - swing * 0.9, 0.2, -0.9], left: [-1.6 + swing * 0.9, -0.9] };
  }

  function choose(which: number, clock: number, by: number): void {
    const { now } = look(which, clock);
    const next = CHOICES.map((_, i) => (chosen + by * (i + 1) + CHOICES.length * (i + 1)) % CHOICES.length).find((i) => make(now, CHOICES[i]!));
    if (next !== undefined) chosen = next;
  }

  function hover(which: number | null, clock: number): void {
    const now = which === null ? null : look(which, clock).now;
    const what = now && make(now, CHOICES[chosen]!) ? CHOICES[chosen]! : null;
    const [board, float] = [BOARDS[which ?? 0]!, 0.15 + 0.01 * Math.sin(clock * 3)];
    const topping = what === "oven" ? null : (what as Topping | null);
    for (let i = 0; i < SLICES; i += 1) place(`choice${i}`, topping ? layerAt(topping, BALL, i, { ...board, turn: board.turn + clock * 0.5 }, 0.62 * sizeOf(now!.size), float) : null);
    place("offered_peel", what === "oven" ? peelUnder([board.at[0], board.at[1] + float * 2, board.at[2]], board.turn + Math.PI) : null);
  }

  function workAtMarble(which: number, clock: number, pressed: (code: string) => boolean): void {
    const { now, seconds } = look(which, clock);
    if (!make(now, CHOICES[chosen]!)) choose(which, clock, 1);
    if (pressed("KeyA")) choose(which, clock, -1);
    if (pressed("KeyD")) choose(which, clock, 1);
    if (pressed("KeyF")) put(which, clock, now.phase === "board" ? "again" : CHOICES[chosen]!);
    if (!pressed("Space")) return;
    const caught = catchAt(seconds);
    if (now.phase === "air") {
      if (caught) put(which, clock, caught);
    } else if (!put(which, clock, "throw")) byDistance(which).some((near) => put(near, clock, "eat"));
  }

  function workAtOven(clock: number, pressed: (code: string) => boolean): void {
    const inside = BOARDS.flatMap((_, i) => (look(i, clock).now.phase === "oven" ? [i] : []));
    if (inside.length === 0) return;
    const step = Number(pressed("KeyD")) - Number(pressed("KeyA"));
    tended = inside[(Math.max(0, inside.indexOf(tended)) + step + inside.length) % inside.length]!;
    if (look(tended, clock).seconds < TIMES.slides) return;
    if (pressed("KeyF")) put(tended, clock, "turn");
    else if (pressed("Space")) put(tended, clock, "out");
  }

  function eatAtTable(clock: number, pressed: (code: string) => boolean): void {
    if (pressed("Space")) byDistance(CLOSEST_TO_TABLES).some((near) => put(near, clock, "eat"));
  }

  function lift(guest: Guest, which: number | null, clock: number, dt: number): void {
    const { now, seconds } = which === null ? { now: BALL, seconds: Infinity } : look(which, clock);
    const feast = lookAtFeast(clock);
    const isHolding = feast.cleared < 0.5 && isHeld(now);
    const isEating = (feast.by === guest.id && feast.sinceBite < TIMES.eats) || BOARDS.some((_, i) => {
      const pie = look(i, clock);
      return pie.by === guest.id && pie.now.eaten > 0 && pie.now.phase === "board" && pie.seconds < TIMES.eats;
    });
    const wanted = isHolding || isEating ? 1 : 0;
    const share = (raised.get(guest.id) ?? 0) + (wanted - (raised.get(guest.id) ?? 0)) * (1 - Math.exp(-dt * ARMS_QUICK));
    raised.set(guest.id, share);
    if (wanted === 0) return;
    const reach = now.phase === "air" ? Math.max(0, 1 - Math.abs(seconds - 0.18) / 0.3) : 0;
    const { ahead, up, top } = heldAt(now.size);
    bend(guest, (_, bearer) => {
      if (isEating) poseArm(bearer, 1, TAKES, share, null);
      else for (const side of [-1, 1] as const) poseArm(bearer, side, { ...ALOFT, at: [side * 0.15, up - 0.04 + (top - up) * reach, ahead] }, share, null);
    });
  }

  return {
    step({ clock, dt, guests, held }: Moment) {
      const pressed = (code: string) => held.has(code) && !heldBefore.has(code);
      const you = guests.find(({ isYou, seat }) => isYou && seat !== null);
      const placeOf = ({ seat }: Guest) => (seat?.startsWith("floor_mat-") ? Number(seat.split("-")[1]) - 1 : null);
      const yours = you ? placeOf(you) : null;
      const { feast, isReady, cleared } = lookAtFeast(clock);
      const isCleared = cleared > 0.5;
      if (feast && isCleared) {
        if (you && (yours !== null || isDining(you)) && isReady && pressed("Space")) notes.write("feast", writeFeast({ ...feast, eaten: feast.eaten + 1 }));
      } else if (yours !== null) workAtMarble(yours, clock, pressed);
      else if (you && isDining(you)) eatAtTable(clock, pressed);
      else if (you) workAtOven(clock, pressed);
      for (const which of BOARDS.keys()) {
        draw(which, clock, guests, isCleared);
        hear(which, clock);
      }
      carry(clock);
      hover(isCleared ? null : yours, clock);
      for (const guest of guests) {
        const which = placeOf(guest);
        if (which !== null || isDining(guest)) lift(guest, which, clock, dt);
      }
      for (const [i, [name, piece]] of steam(HOT, clock).entries()) {
        const { now, seconds } = look(i >> 1, clock);
        place(name, isReady || (!isCleared && now.phase === "board" && now.eaten < SLICES && (seconds < 90 || seconds === Infinity)) ? piece : null);
      }
      if (clock - cheeredAt < TIMES.cheers) direct(keeper, CHEER);
      serveFeast(clock, guests);
      heldBefore = new Set(held);
    },
  };
}
