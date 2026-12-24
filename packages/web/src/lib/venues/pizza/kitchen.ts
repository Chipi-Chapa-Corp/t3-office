import { blend, type Vec } from "../../world/sculptor.ts";
import { CHEER } from "../kitchen/cheer.ts";
import { DISH_SCALE } from "../kitchen/ingredients.ts";
import { crunch, scrape, slap, swish } from "../kitchen/sounds.ts";
import { type Source, steam, type Wisp } from "../kitchen/steam.ts";
import type { Guest, LiveRoom, Moment, Piece, Ring, Room, Running, SeatKey } from "../venue.ts";
import { after, BALL, FLIGHT, FULL, heatOf, isCaught, isPerfect, make, type Move, type Pie, readPie, SLICES, type Topping, TOPPING_NAMES, towards, writePie } from "./pie.ts";
import { bakingAt, BOARDS, byDistance, type Ground, ovenAt, PLACES } from "./places.ts";
import { OVEN } from "./sizes.ts";

const LAYERS = ["crust", ...TOPPING_NAMES] as const;
const SLICE_OF: Readonly<Record<(typeof LAYERS)[number], string>> = { crust: "crust_slice", sauce: "sauce_slice", cheese: "cheese_slice", salami: "salami_slice", mushrooms: "mushroom_slice", olives: "olive_slice", basil: "basil_slice" };
const FLAMES = 7;
const CHOICES: readonly Move[] = [...TOPPING_NAMES, "oven"];
const TIMES = { slides: 0.95, turns: 0.55, drops: 0.4, eats: 0.7, cheers: 2.2 } as const;
const THROW = { from: 0.34, high: 0.85, spin: 9 } as const;
const MOUTH = { up: 1.42, near: 0.22 } as const;
const ARMS = { quick: 14, up: -2.75, ready: -1.35, elbow: -0.35, bite: -1.1, bend: -1.9 } as const;
const DOUGH = [[0, 0xfaf0d8], [0.45, 0xf3d9a4], [0.85, 0xdd9f52], [1.25, 0xb8692d], [1.7, 0x5a3322], [2.4, 0x211a19]] as const;
const CHEESE = [[0, 0xfffaf0], [0.4, 0xfff0c8], [0.9, 0xffd984], [1.3, 0xe9a548], [1.8, 0x7a4526], [2.4, 0x2a1f1c]] as const;

export type Mover = `slice${number}` | `ball${number}` | `disc${number}` | `choice${number}` | `flame${number}` | "peel" | "offered_peel" | Wisp;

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

const baked = (seconds: number, half: number): Pie => ({ ...BALL, phase: "board", size: FULL, baked: seconds, uneven: half });
const HOUSE: readonly Pie[] = [
  { ...baked(16.5, 0), toppings: ["sauce", "cheese", "basil"] },
  { ...BALL, size: 2 },
  BALL,
  { ...BALL, size: FULL, toppings: ["sauce", "cheese", "salami"] },
  { ...baked(16, 1.5), toppings: ["sauce", "cheese", "salami", "mushrooms", "olives"], eaten: 2 },
];

const ease = (share: number): number => {
  const part = Math.min(1, Math.max(0, share));
  return part * part * (3 - 2 * part);
};
const tintAt = (stops: readonly (readonly [number, number])[], heat: number): number => {
  const next = stops.findIndex(([from]) => from > heat);
  if (next < 1) return stops.at(next === 0 ? 0 : -1)![1];
  const [[from, cold], [to, hot]] = [stops[next - 1]!, stops[next]!];
  return blend(cold, hot, (heat - from) / (to - from));
};
const sizeOf = (size: number): number => 0.42 + 0.145 * size;
const moved = ([x, y, z]: Vec, [toX, toY, toZ]: Vec, share: number, arc = 0): Vec => [x + (toX - x) * share, y + (toY - y) * share + arc * Math.sin(Math.PI * share), z + (toZ - z) * share];

function layerAt(layer: (typeof LAYERS)[number], pie: Pie, slice: number, { at, turn }: Ground, size: number, up = 0): Piece {
  const heat = heatOf(pie, slice);
  const wide = DISH_SCALE * size;
  const melted = layer === "cheese" ? 1.25 - 0.6 * ease(heat / 0.8) : layer === "crust" ? 0.55 + 0.6 * ease(heat / 0.7) : 1;
  const tint = layer === "crust" ? tintAt(DOUGH, heat) : layer === "cheese" ? tintAt(CHEESE, heat) : undefined;
  return { asset: SLICE_OF[layer], at: [at[0], at[1] + up, at[2]], turn: turn + towards(slice), scale: [wide, DISH_SCALE * melted, wide], ...(tint === undefined ? {} : { tint }) };
}

interface Scene {
  readonly room: Room;
  readonly place: number;
  readonly now: Pie;
  readonly seconds: number;
  readonly eater: Vec | null;
}

function groundOf({ room, place, now, seconds }: Scene): Ground {
  const [board, baking] = [BOARDS[place]!, bakingAt(room, place)];
  const share = ease(seconds / TIMES.slides);
  const half = now.side > 0 ? 0 : Math.PI;
  if (now.phase === "oven") {
    const isArriving = now.baked < TIMES.slides && now.side > 0;
    return isArriving ? { at: moved(board.at, baking.at, share, 0.22), turn: board.turn * (1 - share) } : { at: baking.at, turn: half - Math.PI * (1 - ease(seconds / TIMES.turns)) };
  }
  if (now.phase === "board" && now.eaten === 0 && share < 1) return { at: moved(baking.at, board.at, share, 0.22), turn: half + (board.turn - half) * share };
  return board;
}

function drawSlices(scene: Scene): (Piece | null)[] {
  const { now, seconds, eater, place } = scene;
  const ground = groundOf(scene);
  const size = sizeOf(now.size);
  const isFlat = now.phase !== "air" && now.size > 0;
  return Array.from({ length: SLICES }, (_, slice) => slice).flatMap((slice) =>
    LAYERS.map((layer): Piece | null => {
      if (!isFlat || (layer !== "crust" && !now.toppings.includes(layer))) return null;
      const isNew = layer !== "crust" && now.phase === "dough" && now.toppings.at(-1) === layer;
      if (slice >= now.eaten) return layerAt(layer, now, slice, ground, size, isNew ? 0.24 * (1 - ease(seconds / TIMES.drops)) : 0);
      if (slice !== now.eaten - 1 || !eater || seconds > TIMES.eats) return null;
      const share = seconds / TIMES.eats;
      return layerAt(layer, now, slice, { at: moved(BOARDS[place]!.at, eater, ease(share * 1.7), 0.12), turn: ground.turn }, size * (share < 0.6 ? 1 : 1 - (share - 0.6) * 2));
    }),
  );
}

function discAt(place: number, size: number, seconds: number): Piece {
  const { at: [x, y, z], turn } = PLACES[place]!;
  const share = Math.min(1, seconds / FLIGHT);
  const wide = DISH_SCALE * (sizeOf(size) + 0.145 * share);
  return {
    asset: "thrown_dough",
    at: [x - Math.sin(turn) * THROW.from, y + 1.32 + THROW.high * 4 * share * (1 - share), z - Math.cos(turn) * THROW.from],
    turn: turn + seconds * THROW.spin,
    pitch: 0.16 * Math.sin(seconds * 5),
    roll: 0.12 * Math.cos(seconds * 6),
    scale: [wide, DISH_SCALE * (0.75 + 0.5 * share), wide],
    tint: DOUGH[0][1],
  };
}

const ballAt = (place: number): Piece => ({ asset: "dough_ball", at: BOARDS[place]!.at, turn: place, scale: [DISH_SCALE, DISH_SCALE, DISH_SCALE], tint: DOUGH[0][1] });

function flameAt(room: Room, i: number, clock: number): Piece {
  const [across, , out] = ovenAt(room);
  const tall = 0.85 + 0.3 * Math.sin(clock * (7 + i * 1.3) + i * 2) + 0.15 * Math.sin(clock * 17 + i);
  return { asset: "flame", at: [across - 0.66 + 0.09 * Math.sin(i * 2.6), OVEN.floor + 0.04, out + 0.2 - i * 0.075], turn: i + clock, scale: [1.1, tall, 1.1] };
}

const HOT: readonly Source[] = BOARDS.flatMap(({ at: [x, y, z] }) => [0, 1].map(() => ({ at: [x, y + 0.03, z], size: 0.55, reach: 0.08 }) as const));
const peelUnder = ([x, y, z]: Vec, turn: number): Piece => ({ asset: "peel", at: [x, y - 0.008, z], turn });

export function equipment(room: Room): Readonly<Record<Mover, Piece>> {
  const slices = HOUSE.flatMap((pie, place) =>
    drawSlices({ room, place, now: pie, seconds: Infinity, eater: null }).map((piece, i) => [`slice${place * SLICES * LAYERS.length + i}`, piece ?? layerAt(LAYERS[i % LAYERS.length]!, pie, 0, BOARDS[place]!, 1)] as const),
  );
  return Object.fromEntries([
    ...slices,
    ...PLACES.flatMap((_, place) => [[`ball${place}`, ballAt(place)], [`disc${place}`, discAt(place, 0, 0)]] as const),
    ...Array.from({ length: SLICES }, (_, i) => [`choice${i}`, layerAt("sauce", BALL, i, BOARDS[0]!, 1)] as const),
    ...Array.from({ length: FLAMES }, (_, i) => [`flame${i}`, flameAt(room, i, 0)] as const),
    ["peel", peelUnder(BOARDS[0]!.at, 0)],
    ["offered_peel", peelUnder(BOARDS[0]!.at, 0)],
    ...steam(HOT, 0),
  ]);
}

export function cook({ room, notes, move, show, play, bend, direct, shine }: LiveRoom<Mover>, keeper: Vec): Running {
  const heard = new Map<number, number>();
  const raised = new Map<string, number>();
  let heldBefore: ReadonlySet<string> = new Set();
  let [chosen, tended, cheeredAt] = [0, 0, -Infinity];

  const look = (place: number, clock: number) => {
    const bench = notes.read(`pie${place}`);
    const note = bench ? readPie(bench) : HOUSE[place]!;
    const seconds = bench ? Math.max(0, clock - bench.at / 1000) : Infinity;
    return { note, seconds, now: bench ? after(note, seconds) : note, by: bench?.by ?? null, at: bench?.at ?? 0 };
  };
  const put = (place: number, clock: number, what: Move): boolean => {
    const made = make(look(place, clock).now, what);
    if (made) notes.write(`pie${place}`, writePie(made));
    return made !== null;
  };
  const place = (name: Mover, piece: Piece | null) => {
    show(name, piece !== null);
    if (piece) move(name, piece);
  };

  function draw(which: number, clock: number, guests: readonly Guest[]): void {
    const { now, seconds, by } = look(which, clock);
    const guest = now.eaten > 0 ? guests.find(({ id }) => id === by) : undefined;
    const eater: Vec | null = guest ? [guest.at[0], MOUTH.up, guest.at[2]] : null;
    for (const [i, piece] of drawSlices({ room, place: which, now, seconds, eater }).entries()) place(`slice${which * SLICES * LAYERS.length + i}`, piece);
    place(`ball${which}`, now.phase === "dough" && now.size === 0 ? ballAt(which) : null);
    place(`disc${which}`, now.phase === "air" ? discAt(which, now.size, seconds) : null);
  }

  function hear(which: number, clock: number): void {
    const { note, at } = look(which, clock);
    const known = heard.get(which);
    heard.set(which, at);
    if (known === undefined || known === at) return;
    const rings: Readonly<Record<Pie["phase"], Ring>> = { air: swish, dough: slap, oven: scrape, board: note.eaten > 0 ? crunch : scrape };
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

  function choose(which: number, clock: number, by: number): void {
    const { now } = look(which, clock);
    const next = CHOICES.map((_, i) => (chosen + by * (i + 1) + CHOICES.length * (i + 1)) % CHOICES.length).find((i) => make(now, CHOICES[i]!));
    if (next !== undefined) chosen = next;
  }

  function hover(which: number | null, clock: number): void {
    const now = which === null ? null : look(which, clock).now;
    const what = now && make(now, CHOICES[chosen]!) ? CHOICES[chosen]! : null;
    const float = 0.15 + 0.01 * Math.sin(clock * 3);
    const topping = what === "oven" ? null : (what as Topping | null);
    for (let i = 0; i < SLICES; i += 1) place(`choice${i}`, topping ? layerAt(topping, BALL, i, { ...BOARDS[which!]!, turn: BOARDS[which!]!.turn + clock * 0.5 }, 0.62 * sizeOf(now!.size), float) : null);
    const board = which === null ? null : BOARDS[which]!;
    place("offered_peel", what === "oven" ? peelUnder([board!.at[0], board!.at[1] + float * 2, board!.at[2]], board!.turn + Math.PI) : null);
  }

  function workAtMarble(which: number, clock: number, pressed: (code: string) => boolean): void {
    const { now, seconds } = look(which, clock);
    if (!make(now, CHOICES[chosen]!)) choose(which, clock, 1);
    if (pressed("KeyA")) choose(which, clock, -1);
    if (pressed("KeyD")) choose(which, clock, 1);
    if (pressed("KeyF")) put(which, clock, now.phase === "board" ? "again" : CHOICES[chosen]!);
    if (!pressed("Space")) return;
    if (now.phase === "air") {
      if (isCaught(seconds)) put(which, clock, "catch");
    } else if (!put(which, clock, "throw")) byDistance(which).some((near) => put(near, clock, "eat"));
  }

  function workAtOven(clock: number, pressed: (code: string) => boolean): void {
    const inside = BOARDS.flatMap((_, i) => (look(i, clock).now.phase === "oven" ? [i] : []));
    if (inside.length === 0) return;
    const step = Number(pressed("KeyD")) - Number(pressed("KeyA"));
    tended = inside[(Math.max(0, inside.indexOf(tended)) + step + inside.length) % inside.length]!;
    const { seconds } = look(tended, clock);
    if (seconds < TIMES.slides) return;
    if (pressed("KeyF")) put(tended, clock, "turn");
    else if (pressed("Space")) put(tended, clock, "out");
  }

  function lift(guest: Guest, which: number, clock: number, dt: number): void {
    const own = look(which, clock);
    const isThrowing = own.now.phase === "air";
    const isEating = BOARDS.some((_, i) => {
      const { now, seconds, by } = look(i, clock);
      return by === guest.id && now.eaten > 0 && now.phase === "board" && seconds < TIMES.eats;
    });
    const reach = isThrowing ? (own.seconds < 0.3 || own.seconds > FLIGHT - 0.35 ? ARMS.up : ARMS.ready) : isEating ? ARMS.bite : 0;
    const before = raised.get(guest.id) ?? 0;
    const now = before + (reach - before) * (1 - Math.exp(-dt * ARMS.quick));
    raised.set(guest.id, now);
    if (now > -0.02) return;
    const share = Math.min(1, now / ARMS.bite);
    bend(guest, ({ rightArm, leftArm, rightElbow, leftElbow }) => {
      for (const [arm, elbow] of isEating ? [[rightArm, rightElbow] as const] : ([[rightArm, rightElbow], [leftArm, leftElbow]] as const)) {
        arm.rotation.x += (now - arm.rotation.x) * share;
        elbow.rotation.x += ((isEating ? ARMS.bend : ARMS.elbow) - elbow.rotation.x) * share;
      }
    });
  }

  return {
    step({ clock, dt, guests, held }: Moment) {
      const pressed = (code: string) => held.has(code) && !heldBefore.has(code);
      const you = guests.find(({ isYou, seat }) => isYou && seat !== null);
      const yours = you?.seat?.startsWith("floor_mat-") ? Number(you.seat.split("-")[1]) - 1 : null;
      if (yours !== null) workAtMarble(yours, clock, pressed);
      else if (you) workAtOven(clock, pressed);
      for (const which of BOARDS.keys()) {
        draw(which, clock, guests);
        hear(which, clock);
      }
      carry(clock);
      hover(yours, clock);
      for (const guest of guests) if (guest.seat?.startsWith("floor_mat-")) lift(guest, Number(guest.seat.split("-")[1]) - 1, clock, dt);
      for (const [i, [name, piece]] of steam(HOT, clock).entries()) {
        const { now, seconds } = look(i >> 1, clock);
        place(name, now.phase === "board" && now.eaten < SLICES && (seconds < 90 || seconds === Infinity) ? piece : null);
      }
      for (let i = 0; i < FLAMES; i += 1) move(`flame${i}`, flameAt(room, i, clock));
      shine(1, 2.6 + 0.35 * Math.sin(clock * 9) + 0.25 * Math.sin(clock * 23));
      if (clock - cheeredAt < TIMES.cheers) direct(keeper, CHEER);
      heldBefore = new Set(held);
    },
  };
}
