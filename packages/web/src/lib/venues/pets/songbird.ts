import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Moment, Piece, SeatKey } from "../venue.ts";
import { type Note, sinceOf } from "./clockwork.ts";
import { squawkNote, whistleNote } from "./noises.ts";
import { lengthOf, singingAt, songOf, whistle } from "./professor.ts";
import { blinkAt, breathAt, News, perform, troupe } from "./stage.ts";

const NOTE = "whistle";
const LATEST = 0.3;
const COCKS_HEAD = 2;
const PERCH: Vec = [2.05, 1.29, -0.62];
const FIRST_SONG = { work: "0:2F:0", at: 0 };
const KEYS = { ArrowLeft: 0, ArrowDown: 1, ArrowUp: 2, ArrowRight: 3 } as const;

export const WHISTLES: readonly SeatKey[] = [
  { code: "ArrowLeft", label: "←", verb: "Whistle low" },
  { code: "ArrowDown", label: "↓", verb: "Higher" },
  { code: "ArrowUp", label: "↑", verb: "Higher still" },
  { code: "ArrowRight", label: "→", verb: "Highest" },
];
export const STAND = { at: [PERCH[0], 0, PERCH[2]] as Vec, stool: [PERCH[0], 0, PERCH[2] - 0.85] as Vec };
export const ON_THE_STAND: Record<string, Piece> = troupe("parrot", [{ body: { asset: "parrot" }, head: { asset: "parrot_head" }, eyes: { asset: "parrot_eyes" } }]);

export class Songbird {
  readonly #room: LiveRoom;
  readonly #news = new News();
  #pressed: ReadonlySet<string> = new Set();
  #known: ReadonlySet<string> | null = null;
  #greetedAt = -Infinity;
  #heard = 0;

  constructor(room: LiveRoom) {
    this.#room = room;
  }

  step({ clock, guests, held }: Moment): void {
    const note = this.#room.notes.read(NOTE) ?? FIRST_SONG;
    if (guests.some(({ isYou, seat }) => isYou && seat?.startsWith("stool"))) {
      for (const [code, pitch] of Object.entries(KEYS)) if (held.has(code) && !this.#pressed.has(code)) this.#room.notes.write(NOTE, whistle(note, clock, pitch));
    }
    this.#pressed = new Set(held);
    if (this.#news.isFresh(note, clock)) this.#room.play(whistleNote((note.work.charCodeAt(note.work.length - 1) - 48) % WHISTLES.length), STAND.stool);
    const known = new Set(guests.map(({ id }) => id));
    if (this.#known && [...known].some((id) => !this.#known!.has(id))) this.#greetedAt = clock;
    this.#known = known;
    const greeting = clock - this.#greetedAt - 1;
    const into = singingAt(note, clock) ?? (greeting >= 0 && greeting < lengthOf(songOf(note)) ? greeting : null);
    this.#sing(note, into);
    this.#draw(clock, into !== null, sinceOf(note, clock) < COCKS_HEAD);
  }

  #sing(note: Note, into: number | null): void {
    const from = into !== null && into - this.#heard > 0 && into - this.#heard < LATEST ? this.#heard : (into ?? 0);
    if (into !== null) for (const { pitch, at } of songOf(note)) if (at >= from && at < into) this.#room.play(squawkNote(pitch), PERCH);
    this.#heard = into ?? 0;
  }

  #draw(clock: number, isSinging: boolean, isListening: boolean): void {
    const beat = Math.sin(clock * 8);
    const look: Vec = isListening ? [0.1, 0, 0.55] : isSinging ? [-0.3 + beat * 0.2, beat * 0.25, 0] : [Math.sin(clock * 0.9) * 0.1, Math.sin(Math.floor(clock * 0.45) * 2.3) * 0.9, 0];
    perform(this.#room, "parrot_0", "parrot", { at: PERCH, heading: Math.PI, roll: isSinging ? beat * 0.12 : Math.sin(clock * 0.5) * 0.02 }, { body: breathAt(clock, 5), head: { turn: look }, eyes: blinkAt(clock, 3) });
  }
}
