import * as THREE from "three";
import type { Air, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import type { Piece, Ring } from "../../venue.ts";
import { BOOKS } from "../books.ts";
import { drawLeaves, OpenBook, paginate } from "../page.ts";
import { CAME, eveningOf, type Evening, type Gift, givenAt, GIFTS, linkAt, LINKS, REST } from "./gifts.ts";
import { PASSAGES } from "./passages.ts";
import { BOOK, CHEST, CLERK, DESK, DOOR, HEARTH, PEGS, POOR_BOX, ROOM, roomWalls, SCUTTLE, SIDEBOARD, SPACES, STOVE, WINDOW } from "./plan.ts";
import { VOICES } from "./score.ts";
import { coalFalls, coinsFall, hourStrikes, knocks, linkFalls } from "./sounds.ts";

const CAROL = BOOKS.find(({ name }) => name === "carol")!;
const DOOR_IS = { opens: 1.4, stays: 16, wide: 1.45 } as const;
const FACES = { near: 1.8, last: 2.2, again: 26 } as const;
const SNOW = { tile: 2.4, pace: 0.42 } as const;
const CALLS_EVERY = 13;
const LINKS_PER_SECOND = 14;
const BURDEN_EVERY = 5;
const BEGINS_AGAIN = 120;
const TABLE_UP = 0.8175;
const LIGHTS = { hearth: 0, clerk: 1, window: 2, desk: 3, lantern: 4, stove: 5 } as const;
const AT_THE_DOOR: Vec = [DOOR.x, 1.1, ROOM.back + 0.15];
const CALLS: Readonly<Partial<Record<Gift, { readonly ring: Ring; readonly at: Vec }>>> = {
  purse: { ring: knocks, at: AT_THE_DOOR },
  leave: { ring: hourStrikes, at: [HEARTH[0] - 0.2, 1.5, HEARTH[2] - 0.4] },
};
const GIVES: Readonly<Record<Gift, { readonly ring: Ring; readonly at: Vec; readonly verb: string }>> = {
  coal: { ring: coalFalls, at: [STOVE[0] + 0.35, 0.6, STOVE[2]], verb: "Put a coal on the clerk's fire" },
  purse: { ring: coinsFall, at: [POOR_BOX[0], POOR_BOX[1], POOR_BOX[2] + 0.15], verb: "Fill the poor box" },
  carol: { ring: knocks, at: AT_THE_DOOR, verb: "Open the door to the carol" },
  leave: { ring: coalFalls, at: [PEGS[0] + 0.2, PEGS[1] - 0.3, PEGS[2]], verb: "Give the clerk the whole day" },
  turkey: { ring: coinsFall, at: [WINDOW.x, 1.2, ROOM.back + 0.5], verb: "Send a boy for the big turkey" },
};
const FLAMES = {
  flame_desk: [DESK[0] - 0.58, 1.014, DESK[2] - 0.18],
  flame_clerk: [CLERK[0] - 0.03, 1.225, CLERK[2] - 0.3],
  flame_mantel: [HEARTH[0] - 0.2, 1.502, HEARTH[2] + 0.1],
  flame_shelf: [HEARTH[0] - 0.2, 1.432, HEARTH[2] + 0.5],
} as const satisfies Readonly<Record<string, Vec>>;
const IN_THE_ROOM = ["room", "sash", "street", "snow", "dawn", "garland"] as const;

type Flame = keyof typeof FLAMES;
type Part =
  | (typeof IN_THE_ROOM)[number]
  | Flame
  | `link_${number}`
  | `burden_${number}`
  | "door" | "hearth" | "fire" | "coals" | "faces" | "desk" | "clerk" | "stove" | "ember" | "scuttle" | "pegs" | "comforter" | "poorbox" | "chest" | "sideboard" | "feast";

interface Names {
  readonly moving: Part;
  readonly gate: never;
  readonly footing: never;
  readonly voice: keyof typeof VOICES;
  readonly arrival: never;
}

const AIRS: readonly Air[] = Array.from({ length: GIFTS.length + 1 }, (_, given) => {
  const warm = given / GIFTS.length;
  return {
    dark: 0.4 - 0.26 * warm,
    moon: 0,
    colour: 0.72 + 0.28 * warm,
    fog: { color: blend(0x39424f, 0xf0c98e, warm), from: 9, to: 60 },
    ambient: { color: blend(0x8a9cb4, 0xffdcae, warm), strength: 0.72 + 0.1 * warm },
    edge: { color: blend(0x9fb4cc, 0xffc98a, warm), strength: 0.45 + 0.03 * warm },
  };
});

function links<T>(count: number, make: (i: number) => T): T[] {
  return Array.from({ length: count }, (_, i) => make(i));
}

function linkPiece(i: number): Piece {
  const { at: [across, up, out], turn } = linkAt(i);
  return { asset: "carol_link", at: [across, up + (i % 2) * 0.012, out], turn, pitch: i % 2 ? 1.05 : 0 };
}

function burdenPiece(i: number): Piece {
  const { at: [across, , out], turn } = linkAt(i * BURDEN_EVERY + 2);
  const side = i % 2 ? 0.13 : -0.13;
  return { asset: "carol_burden", at: [across + Math.sin(turn) * side, 0, out + Math.cos(turn) * side], turn: turn + 0.5 * side };
}

const BURDENS = Math.floor(LINKS / BURDEN_EVERY);

class CountingHouse {
  readonly #live: LiveElsewhere<Names>;
  readonly #book = new OpenBook([BOOK[0], 0.858, BOOK[2]], 0, 0, 0.48);
  readonly #pages = new Map<number, ReturnType<typeof paginate>>();
  #linked = 0;
  #given: number | null = null;
  #called = "";
  #facedAt = -FACES.again;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
    live.hang(this.#book);
  }

  step({ clock, dt, guests }: Now): void {
    const { log, offer, leave } = this.#live;
    if (this.#given === null && guests.length === 1 && eveningOf(log.read(), clock).given === GIFTS.length && eveningOf(log.read(), clock).since > BEGINS_AGAIN) log.restart("");
    if (log.read().length === 0) log.tell(CAME);
    const evening = eveningOf(log.read(), clock);
    const opened = givenAt(log.read(), "carol");
    const ajar = opened === null ? 0 : THREE.MathUtils.smoothstep(clock - opened, 0, DOOR_IS.opens) * (1 - THREE.MathUtils.smoothstep(clock - opened - DOOR_IS.stays, 0, DOOR_IS.opens));
    this.#hear(evening);
    this.#warm(clock, evening, ajar);
    this.#forge(dt, evening.links);
    this.#haunt(clock, evening, guests.find(({ isYou }) => isYou)!.at);
    this.#sing(evening, ajar);
    this.#open(evening.given);
    const { wanted } = evening;
    if (wanted) offer({ at: GIVES[wanted].at, verb: GIVES[wanted].verb, press: () => log.tell(wanted) });
    offer({ at: [BOOK[0], BOOK[1] + 0.1, BOOK[2]], verb: "Close the book", press: () => leave() });
  }

  #hear({ given, wanted, since }: Evening): void {
    const { play } = this.#live;
    if (this.#given !== null && given > this.#given) {
      const { ring, at } = GIVES[GIFTS[given - 1]!];
      play(ring, at);
      if (this.#linked > 0) play(linkFalls, CHEST);
    }
    this.#given = given;
    const call = wanted ? CALLS[wanted] : undefined;
    const nth = `${wanted} ${Math.floor((since - REST) / CALLS_EVERY)}`;
    if (call && nth !== this.#called) play(call.ring, call.at);
    this.#called = nth;
  }

  #warm(clock: number, { given, warmth, since }: Evening, ajar: number): void {
    const { move, show, shine, breathe } = this.#live;
    const isMorning = given === GIFTS.length;
    const flicker = 1 + 0.07 * Math.sin(clock * 11) + 0.05 * Math.sin(clock * 17.3);
    const blaze = 0.42 + 0.14 * warmth;
    move("fire", { asset: "carol_fire", at: [HEARTH[0], 0.16, HEARTH[2]], turn: -Math.PI / 2, scale: [0.7 + 0.08 * warmth, blaze * flicker, 1] });
    for (const [i, name] of (Object.keys(FLAMES) as Flame[]).entries()) {
      move(name, { asset: "carol_flame", at: FLAMES[name], scale: [1, 1 + 0.16 * Math.sin(clock * (9 + i * 1.7) + i), 1] });
      show(name, name !== "flame_clerk" || given < 4);
    }
    show("ember", given > 0);
    show("comforter", given < 4);
    show("feast", isMorning);
    show("dawn", isMorning);
    show("snow", !isMorning);
    move("door", { asset: "carol_door", at: [DOOR.x - DOOR.half + 0.01, 0, ROOM.back + 0.02], turn: -DOOR_IS.wide * ajar });
    move("snow", { asset: "carol_snow", at: [0.12 * Math.sin(clock * 0.5), -((clock * SNOW.pace) % SNOW.tile), 0] });
    const sun = isMorning ? THREE.MathUtils.smoothstep(since, 0, 5) : 0;
    shine(LIGHTS.hearth, (0.7 + 0.42 * warmth) * flicker);
    shine(LIGHTS.clerk, given < 4 ? 0.55 * flicker : 0);
    shine(LIGHTS.window, 0.35 + 2.6 * sun);
    shine(LIGHTS.desk, 0.7 * flicker);
    shine(LIGHTS.lantern, 1.8 * ajar);
    shine(LIGHTS.stove, 0.12 + 0.75 * Math.min(1, warmth) * flicker);
    breathe(AIRS[given]!, 6);
  }

  #forge(dt: number, wanted: number): void {
    const { show, play } = this.#live;
    const before = Math.ceil(this.#linked);
    this.#linked = wanted > this.#linked ? Math.min(wanted, this.#linked + dt * LINKS_PER_SECOND) : Math.max(wanted, this.#linked - dt * LINKS_PER_SECOND * 2);
    const now = Math.ceil(this.#linked);
    for (let i = 0; i < LINKS; i += 1) show(`link_${i}`, i < now);
    for (let i = 0; i < BURDENS; i += 1) show(`burden_${i}`, i * BURDEN_EVERY + 2 < now);
    if (now === before + 1 && now < LINKS) play(linkFalls, linkAt(now - 1).at);
  }

  #haunt(clock: number, { given, links: forged }: Evening, [across, , out]: Vec): void {
    const isNear = Math.hypot(across - HEARTH[0], out - HEARTH[2]) < FACES.near;
    if (isNear && given === 0 && forged > 0 && clock - this.#facedAt > FACES.again) this.#facedAt = clock;
    this.#live.show("faces", clock - this.#facedAt < FACES.last);
  }

  #sing({ given, wanted }: Evening, ajar: number): void {
    const { sing } = this.#live;
    sing("carol", wanted === "carol" ? 0.45 : ajar);
    sing("bells", given === GIFTS.length ? 1 : 0);
    sing("clock", 1);
    sing("fire", 0.4 + 0.12 * given);
  }

  #open(given: number): void {
    if (!this.#pages.has(given)) this.#pages.set(given, paginate(PASSAGES[given]!, (line) => this.#book.measure(line)));
    this.#book.show(String(given), (pen) => drawLeaves(pen, CAROL.title, CAROL.author, this.#pages.get(given)!, 0));
  }
}

const COUNTING_HOUSE: Elsewhere<Names> = {
  lender: null,
  next: [],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: { start: { at: [-0.6, 0, 1.2], turn: Math.PI } },
    air: AIRS[0]!,
    spaces: SPACES,
    floors: [flat({ x0: -ROOM.half, x1: ROOM.half, z0: ROOM.back, z1: ROOM.front }, 0)],
    walls: roomWalls(),
    gates: {},
    footings: {},
    pieces: [],
    borrowed: [],
    moving: {
      ...(Object.fromEntries(IN_THE_ROOM.map((name): [string, Piece] => [name, { asset: `carol_${name}`, at: [0, 0, 0] }])) as Record<(typeof IN_THE_ROOM)[number], Piece>),
      ...(Object.fromEntries(Object.entries(FLAMES).map(([name, at]) => [name, { asset: "carol_flame", at }])) as Record<Flame, Piece>),
      ...(Object.fromEntries(links(LINKS, (i) => [`link_${i}`, linkPiece(i)])) as Record<`link_${number}`, Piece>),
      ...(Object.fromEntries(links(BURDENS, (i) => [`burden_${i}`, burdenPiece(i)])) as Record<`burden_${number}`, Piece>),
      door: { asset: "carol_door", at: [DOOR.x - DOOR.half + 0.01, 0, ROOM.back + 0.02] },
      hearth: { asset: "carol_hearth", at: HEARTH, turn: -Math.PI / 2 },
      fire: { asset: "carol_fire", at: HEARTH, turn: -Math.PI / 2 },
      coals: { asset: "carol_coals", at: HEARTH, turn: -Math.PI / 2 },
      faces: { asset: "carol_faces", at: HEARTH, turn: -Math.PI / 2 },
      desk: { asset: "carol_desk", at: DESK },
      clerk: { asset: "carol_clerk", at: CLERK, turn: Math.PI / 2 },
      stove: { asset: "carol_stove", at: STOVE, turn: Math.PI / 2 },
      ember: { asset: "carol_ember", at: STOVE, turn: Math.PI / 2 },
      scuttle: { asset: "carol_scuttle", at: SCUTTLE, turn: -0.7 },
      pegs: { asset: "carol_pegs", at: PEGS, turn: Math.PI / 2 },
      comforter: { asset: "carol_comforter", at: PEGS, turn: Math.PI / 2 },
      poorbox: { asset: "carol_poorbox", at: POOR_BOX },
      chest: { asset: "carol_chest", at: CHEST, turn: Math.PI },
      sideboard: { asset: "carol_sideboard", at: SIDEBOARD },
      feast: { asset: "carol_feast", at: [SIDEBOARD[0], TABLE_UP, SIDEBOARD[2]] },
    },
    shafts: [],
    panes: [{ at: [WINDOW.x, (WINDOW.sill + WINDOW.head) / 2, ROOM.back - 0.14], size: [WINDOW.half * 2, WINDOW.head - WINDOW.sill] }],
    seats: {},
    keys: {},
    lights: [
      { at: [HEARTH[0] - 0.7, 0.7, HEARTH[2]], reach: 5.5, color: 0xff8f42, strength: 0.7 },
      { at: [FLAMES.flame_clerk[0] + 0.2, 1.5, FLAMES.flame_clerk[2]], reach: 2.4, color: 0xffc070, strength: 0.55 },
      { at: [WINDOW.x, 1.9, ROOM.back + 0.5], reach: 6, color: 0xffdfa8, strength: 0.35 },
      { at: [FLAMES.flame_desk[0], 1.35, FLAMES.flame_desk[2]], reach: 3, color: 0xffbe6c, strength: 0.7 },
      { at: [DOOR.x, 1.7, ROOM.back + 0.3], reach: 4, color: 0xffc67a, strength: 0 },
      { at: [STOVE[0] + 0.5, 0.6, STOVE[2]], reach: 2.6, color: 0xff7d34, strength: 0.12 },
    ],
    voices: VOICES,
  }),
  run: (live) => new CountingHouse(live),
};

export default COUNTING_HOUSE;
