import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import type { Guest, LiveRoom, Moment, Piece, Traveller } from "../venue.ts";
import { GROWN, shrunk, stand } from "./night_counter/growth.ts";
import { bendDrinker, drawDose, Footprints, type Print, soundsBetween } from "./effects.ts";
import { blowFlask } from "./glassware.ts";
import { BREWS, cupFor, type Dose, doseOf, GRINDS, INGREDIENTS, isFound, mixtureIn, MIXTURES, NEEDED, phaseOf, readMortar, SECRET, SIPS, titleOf, withFound, writeMortar } from "./mixtures.ts";
import { ease, FLASK_AT, hideAway, jarAngle, MORTAR_AT, placeMixture, placePhial, raised } from "./placing.ts";
import { GLOBES, isSecret, NIGHT_COUNTER, shineOf } from "./secret.ts";
import { onCounter, WALL } from "./sizes.ts";
import { bubbleUp, chirp, firstEver, fallAsleep, grindStone, gulp, hiccup, pourPowder } from "./sounds.ts";

export const CUPS = 4;
const SETTLED = BREWS + 1;
const POP_SECONDS = 0.7;
const BRIGHTEST = 0.95;

class Ears {
  readonly #heard = new Map<string, number>();

  isNews(name: string, note: Bench | null): boolean {
    const [before, now] = [this.#heard.get(name), note?.at ?? 0];
    this.#heard.set(name, now);
    return before !== undefined && now > before;
  }
}

export class Mixing {
  readonly #room: LiveRoom;
  readonly #ears = new Ears();
  readonly #prints = Array.from({ length: CUPS }, () => ({ of: 0, feet: new Footprints() }));
  readonly #drawn = Array.from({ length: CUPS }, () => 0);
  readonly #popped = new Map<number, number>();
  readonly #shone = [0, 0, 0];
  #small: ReadonlySet<string> = new Set();
  #settled: string | null = null;
  #found: string | null = null;

  constructor(room: LiveRoom) {
    this.#room = room;
    room.hang(blowFlask());
  }

  get #copy(): string {
    return String(this.#room.room.seed);
  }

  step({ dt, clock, guests, passers, away }: Moment): void {
    const { notes } = this.#room;
    const cups = Array.from({ length: CUPS }, (_, k) => notes.read(`cup${k}`));
    this.#stage(notes.read("mortar"), clock);
    this.#blink(clock);
    this.#shrink(away);
    this.#collect(notes.read("found"), clock);
    cups.forEach((cup, k) => this.#carry(k, cup, doseOf(cup, clock), [...guests, ...passers], clock, dt));
    const you = guests.find(({ isYou }) => isYou);
    if (you) this.#serve(you, cups, clock);
  }

  #stage(note: Bench | null, clock: number): void {
    const { play, move } = this.#room;
    const mortar = readMortar(note);
    if (this.#ears.isNews("mortar", note)) {
      const isPoured = mortar.grinds === 0;
      if (mortar.sips === SIPS) play(isPoured ? pourPowder : grindStone, MORTAR_AT);
      if (mortar.sips === SIPS && mortar.grinds === GRINDS) play(bubbleUp, FLASK_AT);
    }
    const isBusy = note !== null && clock - note.at / 1000 < SETTLED;
    const state = note ? `${note.at}` : "empty";
    if (!isBusy && this.#settled === state) return;
    this.#settled = isBusy ? null : state;
    for (const [mover, piece] of Object.entries(placeMixture(note, clock))) move(mover, piece);
  }

  #blink(clock: number): void {
    GLOBES.forEach(({ tint }, i) => {
      const shine = shineOf(i, clock) * BRIGHTEST;
      if (shine !== this.#shone[i]) this.#room.signal(`globe${i}`, tint, shine);
      this.#shone[i] = shine;
    });
  }

  #shrink(away: readonly Traveller[]): void {
    const small = new Map(away.filter(({ place, copy }) => place === NIGHT_COUNTER && copy === this.#copy).map((traveller) => [`small_${traveller.id}`, traveller]));
    for (const key of this.#small) if (!small.has(key)) this.#room.cast(key, null);
    for (const [key, { id, at, facing }] of small) this.#room.cast(key, { like: id, place: stand(shrunk(at), facing + Math.PI, 1 / GROWN) });
    this.#small = new Set(small.keys());
  }

  #collect(note: Bench | null, clock: number): void {
    const found = note?.work ?? "";
    if (this.#ears.isNews("found", note)) this.#room.play(firstEver, [0, WALL.up + 0.7, this.#room.room.back]);
    if (found !== this.#found) {
      [...MIXTURES, SECRET].forEach((_, i) => {
        if (!isFound(found, i) || isFound(this.#found ?? "", i)) return;
        this.#popped.set(i, this.#found === null ? -Infinity : clock);
      });
      this.#found = found;
    }
    for (const [i, since] of this.#popped) {
      const share = Math.min(1, (clock - since) / POP_SECONDS);
      this.#room.move(`phial${i}`, placePhial(this.#room.room, i, ease(share) + Math.sin(share * Math.PI) * 0.7));
      if (share === 1) this.#popped.delete(i);
    }
  }

  #carry(k: number, cup: Bench | null, dose: Dose | null, people: readonly Guest[], clock: number, dt: number): void {
    const { play, bend, inRoom } = this.#room;
    const drinker = dose && people.find(({ id }) => id === dose.by);
    if (this.#ears.isNews(`cup${k}`, cup) && drinker) play(gulp, drinker.at);
    if (!dose || !drinker) {
      this.#draw(k, []);
      return;
    }
    const track = this.#prints[k]!;
    if (track.of !== cup!.at) Object.assign(track, { of: cup!.at, feet: new Footprints() });
    const prints: readonly Print[] = track.feet.walk(drinker.at, clock);
    const { hiccups, chirps } = soundsBetween(dose, dt);
    if (hiccups) play(hiccup, drinker.at);
    if (chirps) play(chirp, drinker.at);
    bend(drinker, (skeleton) => {
      bendDrinker(dose, skeleton);
      const { head } = skeleton;
      head.updateWorldMatrix(true, false);
      this.#draw(k, drawDose(dose, { prints, isFaceSeen: head.visible, locate: (offset) => inRoom(head.localToWorld(new THREE.Vector3(...offset))) }));
    });
  }

  #draw(k: number, pieces: readonly Piece[]): void {
    pieces.forEach((piece, i) => this.#room.move(`speck${k}_${i}`, piece));
    for (let i = pieces.length; i < this.#drawn[k]!; i += 1) this.#room.move(`speck${k}_${i}`, hideAway("puff"));
    this.#drawn[k] = pieces.length;
  }

  #serve(you: Guest, cups: readonly (Bench | null)[], clock: number): void {
    const { notes, offer } = this.#room;
    const note = notes.read("mortar");
    const mortar = readMortar(note);
    const phase = phaseOf(mortar, note ? clock - note.at / 1000 : 0);
    if (phase === "filling") {
      INGREDIENTS.forEach(({ name }, jar) => {
        if (mortar.jars.includes(String(jar))) return;
        const jars = `${mortar.jars}${jar}`;
        offer({ at: raised(onCounter(jarAngle(jar)), 0.2), verb: `Add ${name}`, press: () => notes.write("mortar", writeMortar({ ...mortar, jars, isSecret: jars.length === NEEDED && isSecret(jars, clock) })) });
      });
    }
    if (phase === "grinding") offer({ at: raised(MORTAR_AT, 0.3), verb: "Grind", press: () => notes.write("mortar", writeMortar({ ...mortar, grinds: mortar.grinds + 1 })) });
    if (mortar.isSecret) this.#room.prepare(NIGHT_COUNTER);
    if (phase !== "ready") return;
    const found = notes.read("found")?.work ?? "";
    const sip = () => notes.write("mortar", writeMortar({ ...mortar, sips: mortar.sips - 1 }));
    if (mortar.isSecret) {
      offer({
        at: raised(FLASK_AT, 0.3),
        verb: "Drink what ran up the glass",
        press: () => {
          if (!isFound(found, SECRET)) notes.write("found", withFound(found, SECRET));
          sip();
          this.#room.play(fallAsleep, you.at);
          this.#room.enter(NIGHT_COUNTER, this.#copy);
        },
      });
      return;
    }
    const mixture = mixtureIn(mortar);
    offer({
      at: raised(FLASK_AT, 0.3),
      verb: `Drink the ${titleOf(mixture)}`,
      press: () => {
        const number = MIXTURES.indexOf(mixture);
        notes.write(`cup${cupFor(you.id, cups, clock)}`, mixture);
        if (!isFound(found, number)) notes.write("found", withFound(found, number));
        sip();
      },
    });
  }
}
