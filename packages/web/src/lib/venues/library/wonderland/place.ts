import { type Deed, MOST_DEEDS } from "@t3-office/protocol";
import * as THREE from "three";
import type { Air, Companion, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import { blend, type Vec } from "../../../world/sculptor.ts";
import type { Piece } from "../../venue.ts";
import { bookOpens, chainPull, pageTurn } from "../wing/sounds.ts";
import { BOTTLE, CAKE, GARDEN, type Gate, GATES, HALL, isShut, KEY, LITTLE, ROSES, TABLE } from "./plan.ts";
import { VOICES } from "./score.ts";
import { DID, growthOf, SCALES, sinceDone, type Size } from "./size.ts";
import { growing, shrinking } from "./sounds.ts";

const PAINTED = /^rose (\d+)$/;
const [WHITE, RED] = [0xf7f1e3, 0xd02f3c] as const;
const DRIES_IN = 0.8;
const OPENS_IN = 1.6;
const DRAWN_ASIDE = 0.56;
const FAR = 60;
const CURTAIN_AT: Vec = [LITTLE.x, 0, HALL.back + 0.02];
const THE_WAY_HOME: Vec = [0, 1, HALL.front - 0.05];
const OUTSIDE = HALL.back - LITTLE.deep / 2;
const FIXED = ["hall", "table", "garden"] as const;
const INDOORS: Air = { dark: 0.55, moon: 0, colour: 1, fog: { color: 0x3b2a3c, from: 25, to: 140 }, ambient: { color: 0xffe2bd, strength: 0.95 }, edge: { color: 0xffe2bd, strength: 0.3 } };
const OUTDOORS: Air = { dark: 0, moon: 0, colour: 1, fog: { color: 0xbfe2f2, from: 30, to: 160 }, ambient: { color: 0xfff6e0, strength: 1.05 }, edge: { color: 0xfff6e0, strength: 0.6 } };

type Part = (typeof FIXED)[number] | "key" | "bottle" | "cake" | "curtain" | "door" | `rose_${number}`;

interface Names {
  readonly moving: Part;
  readonly gate: Gate;
  readonly footing: never;
  readonly voice: keyof typeof VOICES;
  readonly arrival: never;
}

const eased = (share: number) => THREE.MathUtils.smoothstep(share, 0, 1);

function paintedIn(deeds: readonly Deed[]): ReadonlyMap<number, number> {
  return new Map(deeds.flatMap(({ what, at }) => {
    const rose = PAINTED.exec(what);
    return rose ? [[Number(rose[1]), at / 1000] as const] : [];
  }));
}

class Wonderland {
  readonly #live: LiveElsewhere<Names>;
  readonly #world = new THREE.Matrix4();
  readonly #place = new THREE.Matrix4();
  #scale: number | null = null;
  #bites = 0;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
  }

  step({ clock, guests }: Now): void {
    const live = this.#live;
    const deeds = live.log.read();
    const you = guests.find(({ isYou }) => isYou)!;
    const { size, scale, isGrowing } = growthOf(deeds, clock);
    if (this.#scale !== null && scale !== this.#scale) {
      const by = scale / this.#scale - 1;
      live.shift([you.at[0] * by, 0, you.at[2] * by]);
    }
    this.#scale = scale;
    this.#hearBites(deeds);
    this.#world.makeScale(scale, scale, scale);
    const unlocked = sinceDone(deeds, DID.unlock, clock);
    for (const gate of Object.keys(GATES) as Gate[]) live.bar(gate, isShut(gate, size, unlocked > OPENS_IN));
    const isOutside = you.at[2] / scale < OUTSIDE;
    live.breathe(isOutside ? OUTDOORS : INDOORS, 1.5);
    live.sing("hall", isOutside ? 0.12 : 1);
    live.sing("garden", isOutside ? 1 : unlocked > 0 ? 0.2 : 0);
    this.#lay(deeds, clock, unlocked);
    if (isGrowing) return;
    this.#offerDeeds(deeds, guests, you, size, scale);
    this.#offerRoses(deeds, you, scale);
  }

  #hearBites(deeds: readonly Deed[]): void {
    const bites = deeds.filter(({ what }) => what === DID.drink || what === DID.eat);
    if (bites.length > this.#bites && this.#bites > 0) this.#live.play(bites.at(-1)!.what === DID.drink ? shrinking : growing, [0, 1, 0]);
    this.#bites = Math.max(1, bites.length);
  }

  #set(part: Part, at: Vec = [0, 0, 0], turn = 0, scale: Vec = [1, 1, 1]): void {
    const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0));
    this.#place.compose(new THREE.Vector3(...at), spin, new THREE.Vector3(...scale)).premultiply(this.#world);
    this.#live.pose(part, this.#place);
  }

  #lay(deeds: readonly Deed[], clock: number, unlocked: number): void {
    for (const part of FIXED) this.#set(part, part === "table" ? TABLE.at : [0, 0, 0]);
    this.#set("bottle", BOTTLE);
    this.#set("cake", CAKE);
    const taken = sinceDone(deeds, DID.key, clock) >= 0;
    this.#live.show("key", !taken || unlocked >= 0);
    if (unlocked >= 0) this.#set("key", [LITTLE.x + LITTLE.half * 0.72, 0.165, HALL.back + 0.02], Math.PI / 2);
    else this.#set("key", KEY, 0.5);
    const aside = eased(sinceDone(deeds, DID.curtain, clock) / OPENS_IN);
    this.#set("curtain", [CURTAIN_AT[0] + aside * DRAWN_ASIDE * 0.75, 0, CURTAIN_AT[2]], 0, [1 - aside * 0.72, 1, 1]);
    this.#set("door", [LITTLE.x - LITTLE.half, 0, HALL.back - 0.02], 1.9 * eased(unlocked / OPENS_IN));
    const painted = paintedIn(deeds);
    ROSES.forEach((at, rose) => {
      const wet = painted.get(rose);
      const color = wet === undefined ? WHITE : blend(WHITE, RED, (clock - wet) / DRIES_IN);
      this.#live.move(`rose_${rose}`, { asset: "wonder_rose", at: [0, 0, 0], tint: color });
      this.#set(`rose_${rose}`, at, 0.6 * Math.sin(rose * 2.1));
    });
  }

  #offerDeeds(deeds: readonly Deed[], guests: readonly Companion[], you: Companion, size: Size, scale: number): void {
    const { offer, log, play, leave } = this.#live;
    const has = (what: string) => deeds.some((deed) => deed.what === what);
    const near = ([across, up, out]: Vec, verb: string, press: () => void): void => {
      const at: Vec = [across * scale, Math.min(up * scale, you.at[1] + 1.4), out * scale];
      offer({ at, verb, press });
    };
    const tell = (what: string) => {
      if (deeds.length < MOST_DEEDS / 2) log.tell(what);
      else log.restart("");
    };
    const isAnyoneOutside = guests.some(({ at }) => at[2] / scale < HALL.back);
    if (size !== "small") {
      near(BOTTLE, "Drink me", () => tell(DID.drink));
      if (!has(DID.key)) {
        near(KEY, "Take the golden key", () => {
          tell(DID.key);
          play(chainPull, KEY);
        });
      }
    }
    if (size !== "large" && !isAnyoneOutside) near(CAKE, "Eat me", () => tell(DID.eat));
    if (!has(DID.curtain)) near(CURTAIN_AT, "Look behind the curtain", () => tell(DID.curtain));
    else if (!has(DID.unlock)) {
      if (has(DID.key) && size === "small") {
        near(CURTAIN_AT, "Unlock the little door", () => {
          tell(DID.unlock);
          play(bookOpens, CURTAIN_AT);
        });
      } else near(CURTAIN_AT, size === "small" ? "Knock" : "Peep through the keyhole", () => play(chainPull, CURTAIN_AT));
    }
    near(THE_WAY_HOME, "Close the book", () => {
      play(pageTurn, you.at);
      leave();
    });
  }

  #offerRoses(deeds: readonly Deed[], { at: [across, up, out] }: Companion, scale: number): void {
    if (scale !== SCALES.small || out / scale > GARDEN.front) return;
    const painted = paintedIn(deeds);
    const white = ROSES.map(([x, , z], rose) => ({ rose, at: [x * scale, up + 1.5, z * scale] as const, away: Math.hypot(x * scale - across, z * scale - out) })).filter(({ rose }) => !painted.has(rose));
    const [nearest] = white.toSorted((a, b) => a.away - b.away);
    if (!nearest) return;
    this.#live.offer({
      at: nearest.at,
      verb: "Paint this rose red",
      press: () => {
        this.#live.log.tell(`rose ${nearest.rose}`);
        this.#live.play(white.length === 1 ? bookOpens : pageTurn, nearest.at);
      },
    });
  }
}

const WONDERLAND: Elsewhere<Names> = {
  lender: null,
  next: [],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: { start: { at: [0, 0, 2.6], turn: Math.PI } },
    air: INDOORS,
    spaces: [{ from: [-FAR, 0, -FAR * 1.3], to: [FAR, 40, FAR], echo: 0.5 }],
    floors: [flat({ x0: -FAR, x1: FAR, z0: -FAR * 1.3, z1: FAR }, 0)],
    walls: [],
    gates: GATES,
    footings: {},
    pieces: [],
    borrowed: [],
    moving: {
      ...(Object.fromEntries([...FIXED, "key", "bottle", "cake", "curtain", "door"].map((part): [string, Piece] => [part, { asset: `wonder_${part}`, at: [0, 0, 0] }])) as Record<Exclude<Part, `rose_${number}`>, Piece>),
      ...(Object.fromEntries(ROSES.map((_, rose): [string, Piece] => [`rose_${rose}`, { asset: "wonder_rose", at: [0, 0, 0], tint: WHITE }])) as Record<`rose_${number}`, Piece>),
    },
    shafts: [],
    panes: [],
    seats: {},
    keys: {},
    lights: [
      { at: [0, 2.3, 1.8], reach: 7, color: 0xffd79a, strength: 1.2 },
      { at: [0, 2.3, -2.4], reach: 7, color: 0xffd79a, strength: 1.2 },
    ],
    voices: VOICES,
  }),
  run: (live) => new Wonderland(live),
};

export default WONDERLAND;
