import { type Deed, MOST_DEEDS } from "@t3-office/protocol";
import * as THREE from "three";
import type { Companion, Elsewhere, LiveElsewhere, Now, Setting } from "../../../elsewhere/elsewhere.ts";
import { flat } from "../../../world/floors.ts";
import type { Vec } from "../../../world/sculptor.ts";
import { GROUNDED, LYING, pose } from "../../../world/seatPoses.ts";
import type { Piece } from "../../venue.ts";
import { BOOKS } from "../books.ts";
import { FAR } from "../far.ts";
import { breakLines, OpenBook, TINTS } from "../page.ts";
import { hash, written, wordsOf } from "../wing/sentence.ts";
import { bellRing, pageTurn } from "../wing/sounds.ts";
import { BACK, CAST, type Catch, type Line, lineNow, PULL } from "./line.ts";
import { BLANKET, EDGE, FLOAT, HEARTH, OAR, RAFT, raftWalls, ROD, WATER, WIGWAM } from "./plan.ts";
import { drift, islandNear, REACHES_SEEN, rippleAt, shoreAt, SIDES, STEERS } from "./river.ts";
import { VOICES } from "./score.ts";
import { splash } from "./sounds.ts";

const CATCHES = ["fish", "boot", "bottle"] as const;
const FISH: Readonly<Record<Exclude<Catch, "old boot" | "bottle with a letter">, { readonly size: number; readonly tint: number }>> = {
  perch: { size: 0.7, tint: 0x9aa65a },
  bream: { size: 1.1, tint: 0xb9b3a0 },
  catfish: { size: 2, tint: 0x6f6a58 },
  "catfish as long as a man": { size: 4.6, tint: 0x57584e },
};
const ROD_TIP: Vec = [ROD[0], ROD[1] + 1, ROD[2] - 2.5];
const HANGS_AT: Vec = [ROD[0] - 0.1, 0.95, ROD[2] + 0.1];
const DECIDES = { from: 150, until: 52 } as const;
const SCREEN = { width: 1024, line: 46, top: 190 } as const;
const HEARD = 34;
const LAND: Vec = [0, 0, 0];

type Part = "logs" | "water" | "sky" | "island" | "oar" | "rod" | "float" | (typeof CATCHES)[number] | `bank_${1 | -1}_${number}`;

interface Names {
  readonly moving: Part;
  readonly gate: never;
  readonly footing: never;
  readonly voice: keyof typeof VOICES;
  readonly arrival: never;
}

class Raft {
  readonly #live: LiveElsewhere<Names>;
  readonly #world = new THREE.Matrix4();
  readonly #place = new THREE.Matrix4();
  readonly #spin = new THREE.Quaternion();
  readonly #angles = new THREE.Euler();
  readonly #letter = new OpenBook([ROD[0] - 0.5, 1.15, ROD[2] + 0.35], 0, 0.9, 0.55);
  #heard: Line["state"] = "resting";
  #tolled = 0;

  constructor(live: LiveElsewhere<Names>) {
    this.#live = live;
    live.hang(this.#letter);
  }

  step({ clock, guests }: Now): void {
    const deeds = this.#live.log.read();
    const aside = drift(clock, deeds);
    this.#flow(clock, aside);
    this.#steer(clock, aside, drift(clock + 1, deeds));
    this.#fish(clock, lineNow(deeds, clock));
    this.#listen(clock, aside);
    this.#offerDeeds(clock, guests.find(({ isYou }) => isYou)!, deeds);
  }

  #at([across, up, out]: Vec, turn: Vec = LAND, scale = 1): THREE.Matrix4 {
    this.#spin.setFromEuler(this.#angles.set(...turn, "YXZ"));
    return this.#place.compose(new THREE.Vector3(across, up, out), this.#spin, new THREE.Vector3(scale, scale, scale));
  }

  #flow(clock: number, aside: number): void {
    const live = this.#live;
    this.#world.copy(this.#at([-aside, 0.03 * Math.sin(clock * 0.9), 0], [0.006 * Math.sin(clock * 0.7), 0, 0.009 * Math.sin(clock * 0.52)]));
    const inWorld = (at: Vec, turn: Vec = LAND, scale = FAR) => this.#at(at, turn, scale).premultiply(this.#world);
    live.pose("sky", inWorld([aside, 0, 0]));
    live.pose("water", inWorld([0, WATER, rippleAt(clock)]));
    live.pose("island", inWorld([0, WATER, -islandNear(clock).ahead], LAND, 1));
    for (const side of SIDES) {
      for (let slot = 0; slot < REACHES_SEEN; slot += 1) {
        const { bank, at: [across, , out] } = shoreAt(clock, side, slot);
        const turn = side > 0 ? 0 : Math.PI;
        live.move(`bank_${side}_${slot}`, { asset: `raft_${bank}`, at: LAND });
        live.pose(`bank_${side}_${slot}`, inWorld([across, WATER, out], [0, turn, 0]));
      }
    }
  }

  #steer(clock: number, aside: number, next: number): void {
    const turn = THREE.MathUtils.clamp((next - aside) * 1.5, -0.6, 0.6);
    this.#live.pose("oar", this.#at(OAR, [0.02 * Math.sin(clock * 0.8), turn, 0]));
  }

  #fish(clock: number, line: Line): void {
    const live = this.#live;
    const isOut = line.state === "waiting" || line.state === "biting";
    const pull = line.state === "biting" ? 0.12 + 0.06 * Math.sin(clock * 17) : line.state === "caught" ? -0.75 : 0;
    live.pose("rod", this.#at(ROD, [-pull, 0, 0]));
    live.show("float", isOut);
    const [across, up, out] = FLOAT;
    const sunk = line.state === "biting" ? 0.16 * Math.abs(Math.sin(line.since * 5.5)) : 0.015 * Math.sin(clock * 1.7);
    live.pose("float", this.#at([across, up - sunk, out], [0.2 * Math.sin(clock * 1.1), 0, 0]));
    const what = line.state === "caught" ? line.what : null;
    live.show("boot", what === "old boot");
    live.show("bottle", what === "bottle with a letter");
    live.show("fish", what !== null && what in FISH);
    if (what && what in FISH) {
      const { size, tint } = FISH[what as keyof typeof FISH];
      const wriggle = 0.3 * Math.sin(clock * 11) * Math.exp(-clock % 1);
      const isGiant = size > 3;
      live.move("fish", { asset: "raft_fish", at: LAND, tint });
      live.pose("fish", isGiant ? this.#at([0.1, 0.32, -1.6], [0, 1.2 + wriggle * 0.3, 0], size) : this.#at(HANGS_AT, [Math.PI / 2, wriggle, 0], size));
    } else if (what) live.pose(what === "old boot" ? "boot" : "bottle", this.#at(HANGS_AT, [0, clock * 0.8, 0], 1.3));
    if (line.state !== this.#heard && (line.state === "biting" || line.state === "caught" || line.state === "waiting")) live.play(splash, FLOAT);
    this.#heard = line.state;
  }

  #listen(clock: number, aside: number): void {
    const { number, ahead } = islandNear(clock);
    const near = Math.max(0, 1 - Math.abs(ahead) / HEARD);
    this.#live.sing("night", 1);
    this.#live.sing("fiddle", near * (aside > 0 ? 1 : 0.25));
    this.#live.sing("banjo", 0.8 * (1 - near));
    if (Math.abs(ahead) < 12 && this.#tolled !== number) {
      this.#tolled = number;
      if (aside < 0) this.#live.play(bellRing, [-14, 4, 0]);
    }
  }

  #offerDeeds(clock: number, { at: [across, , out] }: Companion, deeds: readonly Deed[]): void {
    const { offer, log, play, leave } = this.#live;
    const tell = (what: string) => (deeds.length < MOST_DEEDS / 2 ? log.tell(what) : log.restart(""));
    const line = lineNow(deeds, clock);
    const { ahead } = islandNear(clock);
    if (ahead < DECIDES.from && ahead > DECIDES.until) {
      offer({ at: [OAR[0] - 0.35, OAR[1], OAR[2] - 0.3], verb: "Keep left of the island", press: () => tell(STEERS.left) });
      offer({ at: [OAR[0] + 0.35, OAR[1], OAR[2] - 0.3], verb: "Keep right of the island", press: () => tell(STEERS.right) });
    }
    if (line.state === "resting") offer({ at: ROD, verb: "Cast the line", press: () => tell(CAST) });
    if (line.state === "biting") offer({ at: ROD, verb: "Pull!", press: () => tell(PULL) });
    if (line.state === "caught") offer({ at: ROD, verb: `Put the ${line.what} back`, press: () => tell(BACK) });
    this.#showLetter(line, clock);
    offer({
      at: [WIGWAM.at[0], 0.6, WIGWAM.at[2] - WIGWAM.deep],
      verb: "Close the book",
      press: () => {
        play(pageTurn, [across, 1, out]);
        leave();
      },
    });
  }

  #showLetter(line: Line, clock: number): void {
    if (line.state !== "caught" || line.what !== "bottle with a letter") {
      this.#letter.show(null, () => undefined);
      return;
    }
    const others = BOOKS.filter(({ name }) => name !== "huckleberry");
    const { text, opening } = others[hash(String(Math.round(clock - line.since)), 5) % others.length]!;
    const words = written(wordsOf(text).slice(0, opening));
    this.#letter.show(words, (pen) => {
      pen.font = `italic 44px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
      pen.fillStyle = TINTS.paper;
      pen.fillRect(0, 0, SCREEN.width, SCREEN.width);
      pen.fillStyle = TINTS.ink;
      pen.textAlign = "center";
      const lines = ["Whoever finds this:", "walk", ...breakLines(`“${words}”`, (part) => pen.measureText(part).width, SCREEN.width * 0.8)];
      lines.forEach((part, i) => pen.fillText(part, SCREEN.width / 2, SCREEN.top + i * SCREEN.line * 1.4));
    });
  }
}

const afloat = (name: Part, asset = `raft_${name}`): [Part, Piece] => [name, { asset, at: LAND }];

const RAFT_PLACE: Elsewhere<Names> = {
  lender: null,
  next: [],
  brief: () => "",
  furnish: (): Setting<Names> => ({
    arrivals: { start: { at: [0.2, 0, -0.6], turn: Math.PI } },
    air: { dark: 1, moon: 1, colour: 1, fog: { color: 0x0d1a26, from: 45, to: 300 }, ambient: { color: 0x7a98b8, strength: 0.55 }, edge: { color: 0xa9c4ff, strength: 0.5 } },
    spaces: [{ from: [-30, -5, -40], to: [30, 30, 40], echo: 0.15 }],
    floors: [flat({ x0: -RAFT.half, x1: RAFT.half, z0: -RAFT.long, z1: RAFT.long }, 0)],
    walls: raftWalls(),
    gates: {},
    footings: {},
    pieces: [
      { asset: "raft_wigwam", at: WIGWAM.at },
      { asset: "raft_hearth", at: HEARTH },
      { asset: "raft_blanket", at: BLANKET, turn: Math.PI / 2 },
      { asset: "raft_edge", at: EDGE, turn: Math.PI },
      { asset: "raft_post", at: [OAR[0], 0, OAR[2]] },
      { asset: "raft_post", at: [ROD[0], -0.2, ROD[2]] },
    ],
    borrowed: [],
    moving: Object.fromEntries([
      ["logs", { asset: "raft_logs", at: [0, -0.02, 0] }],
      ...(["water", "sky", "island", "oar", "rod", "float", ...CATCHES] as const).map((name) => afloat(name)),
      ...SIDES.flatMap((side) => Array.from({ length: REACHES_SEEN }, (_, slot) => afloat(`bank_${side}_${slot}`, "raft_trees"))),
    ]) as Record<Part, Piece>,
    shafts: [],
    panes: [],
    seats: { raft_blanket: [pose([0.3, 0.13, 0], Math.PI / 2, LYING)], raft_edge: [pose([0, 0.15, 0.05], 0, GROUNDED)] },
    keys: {},
    lights: [
      { at: [HEARTH[0], 0.7, HEARTH[2]], reach: 5, color: 0xff9a4a, strength: 2.2 },
      { at: [ROD_TIP[0], 2.4, -1], reach: 7, color: 0x9fb8da, strength: 0.7 },
    ],
    voices: VOICES,
  }),
  run: (live) => new Raft(live),
};

export default RAFT_PLACE;
