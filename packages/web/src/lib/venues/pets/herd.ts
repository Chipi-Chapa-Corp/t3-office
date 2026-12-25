import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Moment, Piece } from "../venue.ts";
import { chanceOf, type Note, sinceOf, turnAt } from "./clockwork.ts";
import type { Hands } from "./hands.ts";
import { type Manners, nearestTo } from "./manners.ts";
import { brushing, chime, latch, munch, wheek } from "./noises.ts";
import { callHome, isOnTheLap, leadAt, pigAt, PIGS } from "./pigs.ts";
import { MEADOW } from "./sizes.ts";
import { awayFrom, blinkAt, breathAt, cast, News, perform, setDown, settle, Showing, Ticker, troupe, Walker } from "./stage.ts";

const NOTES = { gate: "gate", lettuce: "lettuce", alarm: "alarm", brushed: "brushed" } as const;
const BREEDS = ["biscuit", "duchess", "pip"] as const;
const EARS = { biscuit: 0xa35a2c, duchess: 0xe3ac68, pip: 0x43322b } as const;
const DUCHESS = 1;
const STROKES = 6;
const STAYS_NEAT = 20 * 3600;
const PLEADS = 4;
const FRIGHTENS = 1.7;
const ALARMS_EVERY = 12;
const STEPS_ASIDE = { within: 0.6, by: 0.42 } as const;
const HINGE: Vec = [MEADOW.door.x - MEADOW.door.w / 2, MEADOW.floor, MEADOW.z1];
const HANDLE: Vec = [MEADOW.door.x + 0.5, 0.95, MEADOW.z1 + 0.12];
const FULL = Math.PI * 2;

export const IN_THE_MEADOW: Record<string, Piece> = {
  ...troupe("pig", BREEDS.map((breed) => ({ body: { asset: breed === "duchess" ? "pig_scruffy" : `pig_${breed}` }, head: { asset: `pig_${breed}_head` }, ears: { asset: "pig_ears", tint: EARS[breed] }, eyes: { asset: "pig_eyes" }, snout: { asset: "pig_snout" }, fore: { asset: "pig_feet" }, hind: { asset: "pig_feet" } }))),
  ...cast({ duchess: { asset: "pig_groomed" }, bow: { asset: "pig_bow" }, meadow_gate: { asset: "meadow_gate" }, dinner: { asset: "lettuce" } }),
};

const slopeAt = ([, up]: Vec): number => (up > 0.01 && up < MEADOW.floor - 0.01 ? 0.5 : 0);
const strokesOf = (note: Note, clock: number): number => (note && sinceOf(note, clock) < STAYS_NEAT ? Number(note.work) : 0);

export class Herd {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #manners: Manners;
  readonly #showing: Showing;
  readonly #walkers = PIGS.map(() => new Walker());
  readonly #aside = PIGS.map((): [number, number] => [0, 0]);
  readonly #news = { gate: new News(), lettuce: new News(), brushed: new News() };
  readonly #pleads = new Ticker();
  #swung = 0;

  constructor(room: LiveRoom, hands: Hands, manners: Manners) {
    this.#room = room;
    this.#hands = hands;
    this.#manners = manners;
    this.#showing = new Showing(room);
  }

  step(moment: Moment): void {
    const { clock, dt, guests } = moment;
    const { notes } = this.#room;
    const [gate, lettuce, alarm, brushed] = [notes.read(NOTES.gate), notes.read(NOTES.lettuce), notes.read(NOTES.alarm), notes.read(NOTES.brushed)];
    const lead = leadAt(gate, clock);
    const isMeal = sinceOf(lettuce, clock) < 20;
    const isNeat = strokesOf(brushed, clock) >= STROKES;
    const spots = PIGS.map((_, i) => this.#stepAside(i, pigAt(i, clock, { gate, lettuce, alarm }), moment));
    for (const [i, { at, look }] of spots.entries()) {
      const { heading, speed, way } = this.#walkers[i]!.step(at, look, dt);
      const [patter, isEating] = [Math.min(1, speed * 3), isMeal && lead === null && speed < 0.1];
      const nibble = isEating ? Math.sin(clock * 21 + i) * 0.09 + 0.2 : Math.sin(clock * 1.3 + i * 2) * 0.05 + (speed < 0.05 ? 0.22 * Math.max(0, Math.sin(clock * 0.5 + i * 2.2)) : 0);
      const popcorn = lead !== null && chanceOf(i, Math.floor(way / 1.9), 51) < 0.3 ? Math.max(0, Math.sin((way % 1.9) * (FULL / 0.8))) * 0.09 * Number(way % 1.9 < 0.4) : 0;
      const step = Math.sin(way * 46);
      perform(this.#room, `pig_${i}`, "pig", { at: [at[0], at[1] + Math.abs(step) * 0.008 * patter + popcorn, at[2]], heading, pitch: popcorn * -2 + slopeAt(at) * Math.cos(heading) * Math.min(1, speed * 4) }, {
        body: { ...breathAt(clock, i), turn: [0, step * 0.05 * patter, step * 0.04 * patter] },
        head: { turn: [nibble, Math.sin(clock * 0.7 + i * 3) * 0.24 * (1 - patter), 0] },
        ears: { turn: [Math.max(0, Math.sin(clock * 1.9 + i * 2.6) - 0.86) * 2.6 * Math.sin(clock * 38) - 0.25 * patter, 0, 0] },
        eyes: blinkAt(clock, i),
        fore: { turn: [step * 0.7 * patter, 0, 0] },
        hind: { turn: [-step * 0.7 * patter, 0, 0] },
      });
      if (i === DUCHESS) this.#dress(at, heading, isNeat);
    }
    this.#swung = settle(this.#swung, lead !== null ? 1 : 0, 6, dt);
    setDown(this.#room, "meadow_gate", HINGE, [0, this.#swung * 1.75, 0]);
    const bites = Math.max(0, 1 - sinceOf(lettuce, clock) / 19);
    this.#showing.set("dinner", bites > 0);
    if (bites > 0) setDown(this.#room, "dinner", [MEADOW.x1 - 0.07, MEADOW.floor + 0.01, Number(lettuce!.work)], [0, 0, 0], [0.5 + bites * 0.7, 0.4 + bites * 0.8, 0.5 + bites * 0.7]);
    this.#sing({ gate, lettuce, brushed }, moment, spots[0]!.at);
    this.#startle(alarm, moment);
    this.#serve(lead, clock, isMeal, strokesOf(brushed, clock), spots[DUCHESS]!.at);
  }

  #dress([x, up, z]: Vec, heading: number, isNeat: boolean): void {
    this.#showing.set("pig_1_body", !isNeat);
    this.#showing.set("duchess", isNeat);
    this.#showing.set("bow", isNeat);
    if (!isNeat) return;
    setDown(this.#room, "duchess", [x, up + 0.092, z], [0, heading, 0]);
    setDown(this.#room, "bow", [x + Math.sin(heading) * 0.12, up + 0.112, z + Math.cos(heading) * 0.12], [0, heading, 0]);
  }

  #stepAside(i: number, { at, look }: { readonly at: Vec; readonly look: number }, { guests, dt }: Moment): { readonly at: Vec; readonly look: number } {
    const aside = this.#aside[i]!;
    const near = at[1] < 0.05 ? nearestTo(at, guests, STEPS_ASIDE.within) : null;
    const away = near ? Math.max(0.05, awayFrom(at, near.at)) : 1;
    const push = near ? (1 - away / STEPS_ASIDE.within) * STEPS_ASIDE.by : 0;
    aside[0] = settle(aside[0], near ? ((at[0] - near.at[0]) / away) * push : 0, 5, dt);
    aside[1] = settle(aside[1], near ? ((at[2] - near.at[2]) / away) * push : 0, 5, dt);
    return { at: [at[0] + aside[0], at[1], at[2] + aside[1]], look };
  }

  #sing({ gate, lettuce, brushed }: { readonly gate: Note; readonly lettuce: Note; readonly brushed: Note }, { clock, guests }: Moment, at: Vec): void {
    if (this.#news.gate.isFresh(gate, clock)) this.#room.play(latch, HANDLE);
    if (this.#news.lettuce.isFresh(lettuce, clock)) this.#room.play(munch, at);
    if (this.#news.brushed.isFresh(brushed, clock)) this.#room.play(Number(brushed!.work) === STROKES ? chime : brushing, at);
    if (this.#pleads.isNext(turnAt(clock, PLEADS).count) && guests.some((guest) => this.#hands.heldBy(guest) === "lettuce")) this.#room.play(wheek, at);
  }

  #startle(alarm: Note, { clock, guests }: Moment): void {
    const you = this.#hands.you;
    if (!you || !guests.includes(you) || sinceOf(alarm, clock) < ALARMS_EVERY) return;
    if (this.#manners.isRushing(you) && awayFrom(you.at, [MEADOW.x1, 0, Math.min(MEADOW.z1, Math.max(MEADOW.z0, you.at[2]))]) < FRIGHTENS) this.#room.notes.write(NOTES.alarm, "1");
  }

  #serve(lead: number | null, clock: number, isMeal: boolean, strokes: number, duchess: Vec): void {
    const { you, yours } = this.#hands;
    const { notes } = this.#room;
    if (!you || you.seat) return;
    const beside: Vec = [MEADOW.x1, 0.95, Math.min(MEADOW.z1 - 0.35, Math.max(MEADOW.z0 + 0.35, you.at[2]))];
    if (lead === null && yours === "lettuce" && !isMeal) this.#room.offer({ at: beside, verb: `Lettuce for ${PIGS.join(", ")}`, press: () => notes.write(NOTES.lettuce, beside[2].toFixed(2)) });
    if (yours === "comb" && strokes < STROKES && awayFrom(you.at, duchess) < 1.25) this.#room.offer({ at: [duchess[0], duchess[1] + 0.3, duchess[2]], verb: `Brush Duchess ${strokes + 1}/${STROKES}`, press: () => notes.write(NOTES.brushed, String(strokes + 1)) });
    if (lead === null && yours === null) this.#room.offer({ at: HANDLE, verb: "Let them out for a run", press: () => notes.write(NOTES.gate, "out") });
    if (lead !== null && isOnTheLap(lead) && yours === "lettuce") this.#room.offer({ at: HANDLE, verb: "Call them home", press: () => notes.write(NOTES.gate, callHome(leadAt(notes.read(NOTES.gate), clock)!)) });
  }
}
