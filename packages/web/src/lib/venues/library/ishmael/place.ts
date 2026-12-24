import { type Deed, MOST_DEEDS } from "@t3-office/protocol";
import * as THREE from "three";
import type { Companion, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import type { Vec } from "../../../world/sculptor.ts";
import type { Piece } from "../../venue.ts";
import { FAR_SCALE } from "../far.ts";
import { chainPull, pageTurn } from "../wing/sounds.ts";
import { COMPANION, DECK, HATCH, HELM, LANTERN, MASTS, NEST, NEST_FLOOR, OVENS, shipWalls, WALKABLE } from "./ship.ts";
import { VOICES } from "./score.ts";
import { blowOut } from "./sounds.ts";
import { CALLED, EYE, isVisiting, TAIL_JOINT, type Whale, whaleAt } from "./watch.ts";

const TURNED = "wheel";
const SPOKE = Math.PI / 7;
const TURNS_IN = 3.5;
const LANTERNS: readonly Vec[] = [[-LANTERN.x, LANTERN.up, MASTS[0]], [LANTERN.x, LANTERN.up, MASTS[1]], [0, 2.02, COMPANION.at]];
const WHEEL_AT: Vec = [0, 0.98, HELM + 0.2];
const AT_THE_RAIL = 1.5;
const BLOW_HOLE: Vec = [0, 2, -10];
const LOOKS = { aside: 0.5, up: 0.4 } as const;
const HEARD_FROM: Vec = [-11, 0, 0];
const STILL = ["deck", "hull", "rigging", "ovens", "companion", "helm", "barrels", "boat"] as const;
const [PORT, STARBOARD] = [-1, 1] as const;

type Part = (typeof STILL)[number] | "sea" | "sky" | "deep" | "whale" | "tail" | "eye_1" | "eye_-1" | "spout" | "wheel" | `lantern_${number}`;

interface Names {
  readonly moving: Part;
  readonly gate: never;
  readonly footing: never;
  readonly voice: keyof typeof VOICES;
  readonly arrival: "nest" | "deck";
}

const { clamp } = THREE.MathUtils;

function eased(share: number): number {
  const s = clamp(share, 0, 1);
  return s * s * (3 - 2 * s);
}

class Watch {
  readonly #live: LiveElsewhere<Names>;
  readonly #roll = new THREE.Matrix4();
  readonly #whale = new THREE.Matrix4();
  readonly #place = new THREE.Matrix4();
  readonly #spin = new THREE.Quaternion();
  readonly #angles = new THREE.Euler();
  readonly #spot = new THREE.Vector3();
  #hasBlown = false;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
  }

  step({ clock, guests }: Now): void {
    const deeds = this.#live.log.read();
    const calledAt = deeds.findLast(({ what }) => what === CALLED)?.at;
    const whale = whaleAt(clock, calledAt === undefined ? null : calledAt / 1000);
    const you = guests.find(({ isYou }) => isYou)!;
    this.#rollTheWorld(clock, deeds);
    this.#swim(whale, clock, guests);
    this.#live.sing("watch", 1 - 0.75 * whale.beside);
    this.#live.sing("whale", Math.max(whale.beside, 0.5 * eased(1 - Math.abs(whale.at[2]) / 26) * Number(whale.at[1] < -6)));
    this.#offerDeeds(you, whale, calledAt === undefined || !isVisiting(clock - calledAt / 1000));
  }

  #at([across, up, out]: Vec, turn: Vec = [0, 0, 0], scale: Vec = [1, 1, 1]): THREE.Matrix4 {
    this.#spin.setFromEuler(this.#angles.set(...turn, "YXZ"));
    return this.#place.compose(this.#spot.set(across, up, out), this.#spin, new THREE.Vector3(...scale));
  }

  #rollTheWorld(clock: number, deeds: readonly Deed[]): void {
    const sway = Math.sin(clock * 0.55);
    this.#roll.copy(this.#at([0, 0.18 * Math.sin(clock * 0.41), 0], [0.012 * Math.sin(clock * 0.37), 0, 0.028 * sway]));
    const turns = deeds.filter(({ what }) => what === TURNED);
    const last = turns.at(-1);
    const turned = turns.length - (last ? 1 - eased((clock - last.at / 1000) / TURNS_IN) : 0);
    this.#live.pose("sea", this.#at([0, 0, 0], [0, 0, 0], FAR_SCALE).premultiply(this.#roll));
    this.#live.pose("deep", this.#roll);
    this.#live.pose("sky", this.#at([0, 0, 0], [0, turned * SPOKE, 0], FAR_SCALE).premultiply(this.#roll));
    this.#live.pose("wheel", this.#at(WHEEL_AT, [0, 0, -turned * Math.PI + 0.06 * sway]));
    LANTERNS.forEach(([across, up, out], i) => this.#live.pose(`lantern_${i}`, this.#at([across, up - 0.42, out], [0, 0, 0.05 * Math.sin(clock * 0.55 + 0.5 + i)])));
  }

  #swim({ at, heading, pitch, blow }: Whale, clock: number, guests: readonly Companion[]): void {
    const live = this.#live;
    this.#whale.copy(this.#at(at, [pitch, heading, 0])).premultiply(this.#roll);
    live.pose("whale", this.#whale);
    live.pose("tail", this.#at(TAIL_JOINT, [0.2 * Math.sin(clock * 1.25), 0, 0]).premultiply(this.#whale));
    const toWhale = this.#whale.clone().invert();
    for (const side of [PORT, STARBOARD]) {
      const eye: Vec = [side * EYE.across, EYE.up, -EYE.ahead];
      const seen = guests.map(({ at: [across, up, out] }) => new THREE.Vector3(across, up + 1.5, out).applyMatrix4(toWhale).sub(this.#spot.set(...eye)));
      const nearest = seen.toSorted((a, b) => a.length() - b.length())[0]!;
      const aside = clamp(Math.atan2(nearest.z * -side, nearest.x * side), -LOOKS.aside, LOOKS.aside);
      const above = clamp(Math.atan2(nearest.y, Math.hypot(nearest.x, nearest.z)), -LOOKS.up, LOOKS.up);
      live.pose(`eye_${side}`, this.#at(eye, [-above, (side * Math.PI) / 2 + aside * side, 0]).premultiply(this.#whale));
    }
    live.show("spout", blow > 0);
    if (blow > 0) {
      const hole = new THREE.Vector3(...BLOW_HOLE).applyMatrix4(this.#whale);
      live.pose("spout", this.#at([hole.x, hole.y, hole.z], [0, 0, 0], [0.5 + 0.5 * blow, Math.max(0.02, blow), 0.5 + 0.5 * blow]));
      if (!this.#hasBlown) live.play(blowOut, HEARD_FROM);
    }
    this.#hasBlown = blow > 0;
  }

  #offerDeeds({ at: [across, up, out] }: Companion, { isInSight }: Whale, isAlone: boolean): void {
    const { offer, play, log, wake, leave } = this.#live;
    const tell = (what: string) => (log.read().length < MOST_DEEDS / 2 || !isAlone ? log.tell(what) : log.restart(""));
    if (up > NEST.up / 2) {
      if (isInSight) offer({ at: [across, up + 1.2, out - 0.3], verb: "There she blows!", press: () => tell(CALLED) });
      offer({ at: [across, up + 0.2, out + 0.3], verb: "Climb down", press: () => wake("deck") });
      return;
    }
    if (isInSight && across < AT_THE_RAIL - DECK.half) offer({ at: [across - 0.4, 1.1, out], verb: "There she blows!", press: () => tell(CALLED) });
    offer({
      at: WHEEL_AT,
      verb: "Give her a turn",
      press: () => {
        tell(TURNED);
        play(chainPull, WHEEL_AT);
      },
    });
    for (const side of [PORT, STARBOARD]) offer({ at: [side * (DECK.half - 0.5), 1.4, MASTS[1]], verb: "Climb to the crow’s nest", press: () => wake("nest") });
    offer({
      at: [0, 1, COMPANION.at - COMPANION.out],
      verb: "Close the book",
      press: () => {
        play(pageTurn, [0, 1, COMPANION.at]);
        leave();
      },
    });
  }
}

const still = (name: (typeof STILL)[number], at: Vec = [0, 0, 0], turn = 0): [Part, Piece] => [name, { asset: `ish_${name}`, at, turn }];

function moving(): Record<Part, Piece> {
  const afloat = (name: Part, asset = `ish_${name}`): [Part, Piece] => [name, { asset, at: [0, 0, 0] }];
  return Object.fromEntries([
    still("deck"),
    still("hull"),
    still("rigging"),
    still("ovens", [0, 0, OVENS.at]),
    still("companion", [0, 0, COMPANION.at]),
    still("helm", [0, 0, HELM]),
    still("barrels", [2.9, 0, -2.2], 0.6),
    still("boat", [DECK.half + 0.95, 1.55, 1]),
    afloat("sea"),
    afloat("sky"),
    afloat("deep"),
    afloat("whale"),
    afloat("tail"),
    afloat("eye_1", "ish_eye"),
    afloat("eye_-1", "ish_eye"),
    afloat("spout"),
    afloat("wheel"),
    ...LANTERNS.map((_, i) => afloat(`lantern_${i}`, "ish_lantern")),
  ]) as Record<Part, Piece>;
}

const ISHMAEL: Elsewhere<Names> = {
  lender: null,
  next: [],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: {
      start: { at: [1.8, 0, 6.6], turn: 0.5 },
      nest: { at: [0, NEST.up, NEST.out], turn: Math.PI / 2 },
      deck: { at: [-2.6, 0, MASTS[1]], turn: 0 },
    },
    air: { dark: 1, moon: 1, colour: 1, fog: { color: 0x0b1626, from: 70, to: 330 }, ambient: { color: 0x6d8fb5, strength: 0.5 }, edge: { color: 0xa9c4ff, strength: 0.6 } },
    spaces: [{ from: [-30, -30, -40], to: [30, 40, 40], echo: 0.25 }],
    floors: [flat(WALKABLE, 0), flat(NEST_FLOOR, NEST.up)],
    walls: [...shipWalls(), { from: [2.1, 0, -3.1], to: [3.9, 3, -1.4] }],
    gates: {},
    footings: {},
    pieces: [],
    borrowed: [],
    moving: moving(),
    shafts: [],
    panes: [{ at: [0, 0.06, 0], size: [HATCH.x * 2, HATCH.out * 2], pitch: -Math.PI / 2 }],
    seats: {},
    keys: {},
    lights: [
      ...LANTERNS.map((at) => ({ at, reach: 6, color: 0xffc27a, strength: 1.7 })),
      { at: [0, 0.7, OVENS.at + OVENS.out + 0.9], reach: 5.5, color: 0xff7a34, strength: 2.2 },
      { at: [0, -5.4, 0], reach: 9, color: 0x4fd0c8, strength: 2.4 },
      { at: [-5, 2.2, 0], reach: 9, color: 0xa9c4e6, strength: 0.9 },
    ],
    voices: VOICES,
  }),
  run: (live) => new Watch(live),
};

export default ISHMAEL;
