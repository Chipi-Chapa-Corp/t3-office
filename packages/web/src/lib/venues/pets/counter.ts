import type { LiveRoom, Moment, Piece } from "../venue.ts";
import type { Hands } from "./hands.ts";
import { JAR, REGISTER } from "./layout.ts";
import { chime, ringBell } from "./noises.ts";
import { News, setDown, several, Showing } from "./stage.ts";

const NOTE = "jar";
const HOLDS = 21;
const LAYER = 7;

export const IN_THE_JAR: Record<string, Piece> = several(HOLDS, "pebble", (i) => ({ asset: "pebble", tint: [0x9fd8c8, 0xc8e6a8, 0xa8cfe8][i % 3]! }));

export class Counter {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #showing: Showing;
  readonly #news = new News();

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
    this.#showing = new Showing(room);
    for (let i = 0; i < HOLDS; i += 1) {
      const [turn, wide] = [i * 2.4, i % LAYER === 0 ? 0 : 0.058];
      setDown(room, `pebble_${i}`, [JAR[0] + Math.sin(turn) * wide, JAR[1] + Math.floor(i / LAYER) * 0.034, JAR[2] + Math.cos(turn) * wide], [0, turn, 0]);
    }
  }

  step({ clock }: Moment): void {
    const { notes } = this.#room;
    const note = notes.read(NOTE);
    const count = Number(note?.work ?? 0);
    for (let i = 0; i < HOLDS; i += 1) this.#showing.set(`pebble_${i}`, i < count);
    if (this.#news.isFresh(note, clock)) this.#room.play(chime, JAR);
    const { you, yours } = this.#hands;
    if (!you || you.seat) return;
    if (yours === "pebble") this.#room.offer({ at: JAR, verb: "Drop the pebble in the jar", press: () => {
      notes.write(NOTE, String(count + 1));
      this.#hands.empty();
    } });
    if (yours === null) this.#room.offer({ at: REGISTER, verb: "Ring the bell", press: () => this.#room.play(ringBell, REGISTER) });
  }
}
