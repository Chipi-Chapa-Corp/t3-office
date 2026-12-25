import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Moment, Piece } from "../venue.ts";
import { chanceOf, sinceOf, turnAt } from "./clockwork.ts";
import type { Hands } from "./hands.ts";
import { comeHome, dashFrom, type Escapade, houdiniAt, isTired, slipAway } from "./houdini.ts";
import type { Manners } from "./manners.ts";
import { chime, latch, rustle, squeak } from "./noises.ts";
import { CAGE, WHEEL } from "./sizes.ts";
import { awayFrom, blinkAt, breathAt, cast, flickAt, News, perform, setDown, several, Showing, Ticker, troupe, Walker } from "./stage.ts";

const NOTE = "houdini";
const TALLIES = 25;
const HOLDS_BREATH = 0.7;
const STARTLES = 1.05;
const IN_REACH = 1.3;
const RUSTLES_EVERY = 6;
const JOGS = 40;
const SPINS = 6.5;
const SETTLES = 3;
const LATCH: Vec = [CAGE.x - CAGE.d / 2, CAGE.top + 0.3, CAGE.z];
const HUB: Vec = [CAGE.x, CAGE.top + WHEEL.up, CAGE.z + WHEEL.x];
const BOARD: Vec = [4.94, 1.95, CAGE.z];

export const ON_THE_RUN: Record<string, Piece> = {
  ...troupe("hamster", [{ body: { asset: "hamster" }, ears: { asset: "hamster_ears" }, eyes: { asset: "hamster_eyes" }, paws: { asset: "hamster_paws" }, feet: { asset: "hamster_feet" } }]),
  ...several(TALLIES, "tally", () => ({ asset: "tally" })),
  ...cast({ wheel: { asset: "wheel" }, crumbs: { asset: "crumbs" } }),
};

export class Runaway {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #manners: Manners;
  readonly #showing: Showing;
  readonly #walker = new Walker();
  readonly #news = new News();
  readonly #rustles = new Ticker();
  #clock = 0;

  constructor(room: LiveRoom, hands: Hands, manners: Manners) {
    this.#room = room;
    this.#hands = hands;
    this.#manners = manners;
    this.#showing = new Showing(room);
    for (let i = 0; i < TALLIES; i += 1) {
      const isStruck = i % 5 === 4;
      const along = (isStruck ? 1.5 : i % 5) * 0.03 + Math.floor(i / 5) * 0.16 - 0.36;
      setDown(room, `tally_${i}`, [BOARD[0] - 0.045, BOARD[1] - 0.08, BOARD[2] + along], [0, -Math.PI / 2, isStruck ? 1.15 : 0], isStruck ? [1, 2.1, 1] : [1, 1, 1]);
    }
  }

  step({ clock, hour, dt, guests }: Moment): void {
    this.#clock = clock;
    const note = this.#room.notes.read(NOTE);
    const escapade = houdiniAt(note, clock);
    const { times, lair, place, isTryingTheLatch } = escapade;
    const holder = guests.find((guest) => this.#hands.heldBy(guest) === "hamster");
    for (let i = 0; i < TALLIES; i += 1) this.#showing.set(`tally_${i}`, times > 0 && i <= (times - 1) % TALLIES);
    const isJogging = !holder && lair === null && !isTryingTheLatch && (hour > 19 || hour < 8 || chanceOf(turnAt(clock, JOGS).count, 81) < 0.5);
    setDown(this.#room, "wheel", HUB, [0, -Math.PI / 2, isJogging ? clock * -SPINS : 0]);
    this.#showing.set("crumbs", !holder && lair !== null);
    if (lair !== null) setDown(this.#room, "crumbs", [place.at[0], 0.005, place.at[2]]);
    if (holder) this.#sit(this.#hands.palmOf(holder), holder.facing, clock, 0);
    else if (isJogging) this.#sit([HUB[0], HUB[1] - WHEEL.radius + 0.008, HUB[2]], 0, clock, 1);
    else if (lair === null) this.#sit(isTryingTheLatch ? [CAGE.x - 0.17, CAGE.top + 0.1, CAGE.z - 0.02] : [CAGE.x - 0.03, CAGE.top + 0.065, CAGE.z - 0.14], -Math.PI / 2, clock, 0, isTryingTheLatch ? -0.9 : 0);
    else {
      const { heading, speed } = this.#walker.step(place.at, place.look, dt);
      this.#sit(place.at, heading, clock, Math.min(1, speed));
    }
    const isNew = this.#news.isFresh(note, clock);
    if (isNew) this.#room.play(note!.work.startsWith("home") ? chime : squeak, holder ? holder.at : place.at);
    if (this.#rustles.isNext(turnAt(clock, RUSTLES_EVERY).count) && !holder && (lair !== null || isTryingTheLatch)) this.#room.play(isTryingTheLatch ? latch : rustle, place.at);
    this.#play(escapade, holder !== undefined);
  }

  #sit(at: Vec, heading: number, clock: number, run: number, pitch = 0): void {
    const beat = Math.sin(clock * 30);
    const nibble = Math.sin(clock * 17) * (1 - run);
    perform(this.#room, "hamster_0", "hamster", { at: [at[0], at[1] + Math.abs(beat) * 0.006 * run, at[2]], heading: heading + Math.sin(clock * 0.9) * 0.18 * (1 - run) + beat * 0.05 * run, pitch: pitch - 0.16 * (1 - run) + nibble * 0.012, size: 1.25 }, {
      body: breathAt(clock * 2, 1, 0.02),
      ears: { turn: [flickAt(clock, 6) - 0.4 * run, 0, 0] },
      eyes: blinkAt(clock, 6),
      paws: { shift: [0, nibble * 0.0016 - 0.016 * run, 0], turn: [-beat * 0.5 * run, 0, 0] },
      feet: { turn: [beat * 0.3 * run, 0, 0] },
    });
  }

  #play(escapade: Escapade, isHeld: boolean): void {
    const { you, yours } = this.#hands;
    const { notes } = this.#room;
    if (!you || you.seat) return;
    if (yours === "hamster") {
      this.#room.offer({ at: LATCH, verb: "Put Houdini back", press: () => {
        notes.write(NOTE, comeHome(escapade.times + 1));
        this.#hands.empty();
      } });
      return;
    }
    if (isHeld) return;
    if (escapade.isTryingTheLatch) this.#room.offer({ at: LATCH, verb: "Hold the latch shut", press: () => notes.write(NOTE, comeHome(escapade.times)) });
    if (escapade.lair === null) return;
    const away = awayFrom(you.at, escapade.place.at);
    const isCalm = this.#manners.stillFor(you) > HOLDS_BREATH;
    if (away < STARTLES && !isCalm && !isTired(escapade) && sinceOf(notes.read(NOTE), this.#clock) > SETTLES) notes.write(NOTE, dashFrom(escapade));
    else if (away < IN_REACH && (isCalm || isTired(escapade)) && yours === null) {
      const [x, , z] = escapade.place.at;
      this.#room.offer({ at: [x, 0.1, z], verb: "Catch Houdini", press: () => {
        notes.write(NOTE, slipAway(escapade.times));
        this.#hands.fill("hamster");
      } });
    }
  }
}
