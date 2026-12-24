import type { LiveRoom, Moment, Piece } from "../venue.ts";
import { sinceOf, type Span, swell } from "./clockwork.ts";
import { expressAt } from "./express.ts";
import type { Hands } from "./hands.ts";
import { hum, munch } from "./noises.ts";
import { awayFrom, blinkAt, breathAt, News, perform, troupe, Walker } from "./stage.ts";

const NOTE = "express";
const SHY: Span = { rise: 0.35, until: 4, gone: 7 };
const FED: Span = { rise: 1, until: 5, gone: 6.5 };
const IN_REACH = 1.2;
const STEP = 260;

export const ON_THE_LINE: Record<string, Piece> = troupe("tortoise", [{ body: { asset: "tortoise" }, head: { asset: "tortoise_head" }, eyes: { asset: "tortoise_eyes" }, fore: { asset: "tortoise_feet" }, hind: { asset: "tortoise_feet" } }]);

export class Tortoise {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #walker = new Walker();
  readonly #news = new News();

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
  }

  step({ clock, dt }: Moment): void {
    const note = this.#room.notes.read(NOTE);
    const { at, look } = expressAt(clock);
    const { way, heading } = this.#walker.step(at, look, dt);
    const isFed = note?.work === "leaf";
    const [shy, fed] = [isFed ? 0 : swell(sinceOf(note, clock), SHY), isFed ? swell(sinceOf(note, clock), FED) : 0];
    const pace = Math.sin(way * STEP) * 0.5 * (1 - shy);
    const tucked = { shift: [0, 0, -0.06 * shy], size: [1 - shy * 0.3, 1 - shy * 0.3, 1 - shy * 0.4] } as const;
    perform(this.#room, "tortoise_0", "tortoise", { at: [at[0], at[1] - 0.03 * shy, at[2]], heading, roll: pace * 0.06 }, {
      head: { turn: [-0.2 - fed * 0.25 + Math.sin(clock * 9) * 0.12 * fed, Math.sin(clock * 0.4) * 0.35 * (1 - fed), 0], ...tucked },
      eyes: blinkAt(clock * 0.6, 2),
      body: breathAt(clock * 0.5, 0, 0.006),
      fore: { turn: [pace, 0, 0], size: tucked.size },
      hind: { turn: [-pace, 0, 0], size: tucked.size },
    });
    if (this.#news.isFresh(note, clock)) this.#room.play(isFed ? munch : hum, at);
    const { you, yours } = this.#hands;
    if (!you || you.seat || awayFrom(you.at, at) > IN_REACH || shy + fed > 0 || (yours !== null && yours !== "lettuce")) return;
    this.#room.offer({ at: [at[0], 0.15, at[2]], verb: yours ? "Share a leaf with Express" : "Pat Express", press: () => this.#room.notes.write(NOTE, yours ? "leaf" : "pat") });
  }
}
