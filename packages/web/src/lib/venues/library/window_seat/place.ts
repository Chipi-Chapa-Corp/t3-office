import * as THREE from "three";
import type { Air, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import { GROUNDED, pose } from "../../../world/seatPoses.ts";
import type { Piece } from "../../venue.ts";
import { BOOKS } from "../books.ts";
import { FAR_SCALE } from "../far.ts";
import { drawLeaves, OpenBook, paginate } from "../page.ts";
import { pageTurn } from "../wing/sounds.ts";
import { ARMCHAIR, CUSHION, FIRE, PANE, RECESS, ROBIN, ROOM, roomWalls, SPACES, TABLE, TEA } from "./plan.ts";
import { VOICES } from "./score.ts";
import { robinSings } from "./sounds.ts";
import { given, ROSE, SAT } from "./stillness.ts";

const EYRE = BOOKS.find(({ name }) => name === "eyre")!;
const CURTAIN = { open: 0.27, shut: 1.13, pace: 0.55, at: 1.15 } as const;
const FALLS = { tile: 2.4, pace: 7.5 } as const;
const SINGS_EVERY = 19;
const SEATS = [{ side: -1, turn: Math.PI / 2 }, { side: 1, turn: -Math.PI / 2 }] as const;
const TURNS = { KeyD: 1, KeyA: -1 } as const;
const WINDOW = 0;
const HEARTH = 1;
const LIT = 2;
const BY_THE_WINDOW = /seat_cushion-/;

type Part = "room" | "sash" | "outside" | "rain" | "curtain_left" | "curtain_right" | "robin" | "tea" | "fire";

interface Names {
  readonly moving: Part;
  readonly gate: never;
  readonly footing: never;
  readonly voice: keyof typeof VOICES;
  readonly arrival: never;
}

function airOf(sun: number): Air {
  return {
    dark: 0.35 - 0.3 * sun,
    moon: 0,
    colour: 0.86 + 0.14 * sun,
    fog: { color: sun > 0.5 ? 0xd9d3c2 : 0xaab6bf, from: 12, to: 90 },
    ambient: { color: sun > 0.5 ? 0xffe6c2 : 0xc4d0dc, strength: 0.55 + 0.25 * sun },
    edge: { color: sun > 0.5 ? 0xffd9a0 : 0xc4d0dc, strength: 0.25 + 0.3 * sun },
  };
}

const GREY = airOf(0);
const GOLDEN = airOf(1);

class WindowSeat {
  readonly #live: LiveElsewhere<Names>;
  readonly #pages = SEATS.map(({ side, turn }) => new OpenBook([side * 0.08, CUSHION[1] + 0.42, CUSHION[2] + 0.04], -turn, 0.75, 0.42));
  #leaves: ReturnType<typeof paginate> | null = null;
  #spread = 0;
  #seat: string | null = null;
  #held: ReadonlySet<string> = new Set();
  #drawn = 0;
  #sung = 0;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
    for (const page of this.#pages) live.hang(page);
  }

  step({ clock, dt, guests, held }: Now): void {
    const you = guests.find(({ isYou }) => isYou)!;
    const inWindow = ({ seat }: Pick<typeof you, "seat">) => seat !== null && BY_THE_WINDOW.test(seat);
    const others = guests.some((guest) => !guest.isYou && inWindow(guest));
    const seat = inWindow(you) ? you.seat : null;
    this.#settle(seat, others);
    const deeds = seat || others ? this.#live.log.read() : [];
    this.#drawCurtain(dt, seat !== null || others);
    this.#burn(clock);
    this.#giveThings(clock, (gift) => given(gift, deeds, clock));
    this.#readTo(seat, held);
    if (!you.seat) this.#live.offer({ at: [-1.3, 1.1, ROOM.front - 0.1], verb: "Close the book", press: () => this.#live.leave() });
    this.#held = held;
  }

  #burn(clock: number): void {
    const flicker = 1 + 0.09 * Math.sin(clock * 11) + 0.07 * Math.sin(clock * 6.3 + 1);
    this.#live.move("fire", { asset: "seat_fire", at: [FIRE[0], 0.16, FIRE[2]], turn: -Math.PI / 2, scale: [1, flicker, 1] });
    this.#live.signal("fire", 0xffffff, LIT);
    this.#live.shine(HEARTH, 1.8 * (0.9 + 0.1 * flicker));
  }

  #settle(seat: string | null, others: boolean): void {
    if (seat === this.#seat) return;
    const { log } = this.#live;
    if (seat && !others && log.read().at(-1)?.what === SAT) log.tell(ROSE);
    if (seat) log.tell(SAT);
    else if (!others) log.tell(ROSE);
    this.#seat = seat;
  }

  #drawCurtain(dt: number, isShut: boolean): void {
    this.#drawn = THREE.MathUtils.clamp(this.#drawn + (isShut ? dt : -dt) * CURTAIN.pace, 0, 1);
    const wide = CURTAIN.open + (CURTAIN.shut - CURTAIN.open) * THREE.MathUtils.smoothstep(this.#drawn, 0, 1);
    this.#live.move("curtain_left", { asset: "seat_curtain", at: [-CURTAIN.at, 0, ROOM.back + 0.12], scale: [wide, 1, 1] });
    this.#live.move("curtain_right", { asset: "seat_curtain", at: [CURTAIN.at, 0, ROOM.back + 0.12], turn: Math.PI, scale: [wide, 1, 1] });
    this.#live.sing("room", 1 - 0.75 * this.#drawn);
  }

  #giveThings(clock: number, share: (gift: Parameters<typeof given>[0]) => number): void {
    const { move, show, sing, shine, breathe, play } = this.#live;
    const [robin, clearing, sun] = [share("robin"), share("clearing"), share("sun")];
    const hop = Math.max(0, Math.sin(clock * 9)) * (clock % 7 < 0.7 ? 0.03 : 0);
    show("robin", robin > 0);
    move("robin", { asset: "seat_robin", at: [ROBIN[0] + 2.4 * (1 - robin), ROBIN[1] + 1.5 * (1 - robin) + hop, ROBIN[2] - 1.8 * (1 - robin)], turn: 0.5 * Math.sin(Math.floor(clock / 3.1) * 2.3) });
    if (robin === 1 && Math.floor(clock / SINGS_EVERY) !== this.#sung) {
      this.#sung = Math.floor(clock / SINGS_EVERY);
      play(robinSings, ROBIN);
    }
    show("tea", share("tea") > 0);
    show("rain", clearing < 0.9);
    move("rain", { asset: "seat_rain", at: [0, 1.2 - ((clock * FALLS.pace) % FALLS.tile), 0] });
    sing("rain", 1 - clearing);
    sing("drips", clearing);
    shine(WINDOW, 0.9 + 2.2 * sun);
    breathe(sun > 0 ? GOLDEN : GREY, 14);
  }

  #readTo(seat: string | null, held: ReadonlySet<string>): void {
    const place = seat ? Number(seat.at(-1)) % SEATS.length : -1;
    this.#pages.forEach((page, i) => {
      if (i !== place) {
        page.show(null, () => undefined);
        return;
      }
      const leaves = (this.#leaves ??= paginate(EYRE.text, (line) => page.measure(line)));
      const spreads = Math.ceil(leaves.length / 2);
      for (const [code, by] of Object.entries(TURNS)) {
        if (!held.has(code) || this.#held.has(code)) continue;
        this.#spread = (this.#spread + by + spreads) % spreads;
        this.#live.play(pageTurn, CUSHION);
      }
      page.show(String(this.#spread), (pen) => drawLeaves(pen, EYRE.title, EYRE.author, leaves, this.#spread));
    });
  }
}

const still = (name: Part): [Part, Piece] => [name, { asset: `seat_${name.split("_")[0]!}`, at: [0, 0, 0] }];

const WINDOW_SEAT: Elsewhere<Names> = {
  lender: null,
  next: [],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: { start: { at: [0.5, 0, 1.2], turn: Math.PI } },
    air: GREY,
    spaces: SPACES,
    floors: [flat({ x0: -ROOM.half, x1: ROOM.half, z0: ROOM.back, z1: ROOM.front }, 0)],
    walls: roomWalls(),
    gates: {},
    footings: {},
    pieces: [
      { asset: "seat_cushion", at: CUSHION },
      { asset: "seat_bookcase", at: [-ROOM.half + 0.2, 0, -0.9], turn: Math.PI / 2 },
      { asset: "seat_fireplace", at: FIRE, turn: -Math.PI / 2 },
      { asset: "seat_table", at: TABLE },
      { asset: "seat_armchair", at: ARMCHAIR, turn: 2.35 },
      { asset: "seat_rug", at: [0.45, 0, -0.35] },
      { asset: "seat_wreck", at: [ROOM.half, 1.98, FIRE[2]], turn: -Math.PI / 2 },
      { asset: "seat_shade", at: [-1.92, 1.72, ROOM.back] },
      { asset: "seat_shadow", at: [1.92, 1.72, ROOM.back] },
    ],
    borrowed: [],
    moving: {
      ...(Object.fromEntries((["room", "sash", "rain", "curtain_left", "curtain_right", "robin", "fire"] as const).map(still)) as Record<Exclude<Part, "tea" | "outside">, Piece>),
      outside: { asset: "seat_outside", at: [0, 0, 0], scale: FAR_SCALE },
      tea: { asset: "seat_tea", at: TEA },
    },
    shafts: [],
    panes: [{ at: [0, (RECESS.sill + RECESS.head) / 2, PANE - 0.01], size: [RECESS.half * 2, RECESS.head - RECESS.sill] }],
    seats: { seat_cushion: SEATS.map(({ side, turn }) => pose([side * 0.6, 0.13, 0.05], turn, { ...GROUNDED, verb: "Sit in the window" })), seat_armchair: [pose([0, 0.46, 0.02])] },
    keys: { seat_cushion: [{ code: "KeyD", label: "D", verb: "Turn the page" }, { code: "KeyA", label: "A", verb: "Page back" }] },
    lights: [
      { at: [0, 1.9, PANE + 0.5], reach: 5, color: 0xe6eef4, strength: 0.9 },
      { at: [FIRE[0] - 0.6, 0.7, FIRE[2]], reach: 4, color: 0xff9148, strength: 1.8 },
    ],
    voices: VOICES,
  }),
  run: (live) => new WindowSeat(live),
};

export default WINDOW_SEAT;
