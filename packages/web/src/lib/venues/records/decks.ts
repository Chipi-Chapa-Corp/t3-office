import type { Vec } from "../../world/sculptor.ts";
import type { LiveRoom, Moment, Piece } from "../venue.ts";
import type { Hands } from "./hands.ts";
import { CROSSFADER, DECK_SPOTS } from "./layout.ts";
import { dropNeedle } from "./noises.ts";
import { beatSecondsOf, labelOf, readRecording, type Recording, titleOf, writeRecording } from "./recording.ts";
import { Turntable } from "./turntable.ts";

const SPIN = (33.3 / 60) * Math.PI * 2;
const REACH = 0.95;
const ARM = { resting: -0.42, first: 0.02, last: 0.3, seconds: 0.9, side: 180 } as const;
const SLIDES_IN = 1.4;
const SLIDER = 0.05;
const FADER = "fader";

export interface Beat {
  readonly beats: number;
  readonly loudness: number;
}

const ease = (share: number) => share * share * (3 - 2 * share);
const noteOf = (deck: number) => `deck-${deck}`;

const placeDisc = ([across, up, out]: Vec, spun: number, tint: number): Piece => ({ asset: "disc", at: [across - 0.03, up + 0.01, out], turn: -spun, tint });
const placeArm = ([across, up, out]: Vec, turn: number): Piece => ({ asset: "arm", at: [across + 0.2, up + 0.045, out - 0.14], turn });
const placeFader = (share: number): Piece => ({ asset: "fader", at: [CROSSFADER[0] + (share * 2 - 1) * SLIDER, CROSSFADER[1], CROSSFADER[2]] });

export const ON_THE_DECKS: Record<string, Piece> = {
  ...Object.fromEntries(DECK_SPOTS.flatMap((spot, i) => [[`disc_${i}`, placeDisc(spot, 0, 0xffffff)], [`arm_${i}`, placeArm(spot, ARM.resting)]])),
  fader: placeFader(0),
};

interface Laid {
  readonly recording: Recording;
  readonly elapsed: number;
}

export class Decks {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #turntables: readonly Turntable[];
  readonly #heard: (string | null)[];

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
    this.#turntables = DECK_SPOTS.map(() => new Turntable(room));
    this.#heard = DECK_SPOTS.map(() => null);
    for (const i of DECK_SPOTS.keys()) room.show(`disc_${i}`, false);
  }

  step(moment: Moment, hush: number): Beat | null {
    const share = this.#slide(moment.clock);
    const laid = DECK_SPOTS.map((_, i) => this.#laidOn(i, moment.clock));
    const beats = laid.flatMap((on, i): Beat[] => {
      this.#turn(i, on);
      const loudness = Math.cos((Math.abs(share - i) * Math.PI) / 2);
      if (!on) this.#turntables[i]!.lift();
      else if (on.elapsed > ARM.seconds) this.#turntables[i]!.play(on.recording, on.elapsed - ARM.seconds, loudness * hush, DECK_SPOTS[i]!);
      return on ? [{ beats: (on.elapsed - ARM.seconds) / beatSecondsOf(on.recording), loudness }] : [];
    });
    const you = moment.guests.find(({ isYou, seat }) => isYou && !seat);
    if (you) for (const [i, spot] of DECK_SPOTS.entries()) if (Math.hypot(you.at[0] - spot[0], you.at[2] - spot[2]) < REACH) this.#offer(i, laid, share);
    return beats.toSorted((one, other) => other.loudness - one.loudness)[0] ?? null;
  }

  #laidOn(deck: number, clock: number): Laid | null {
    const note = this.#room.notes.read(noteOf(deck));
    const recording = note && readRecording(note.work);
    return recording ? { recording, elapsed: Math.max(0, clock - note.at / 1000) } : null;
  }

  #slide(clock: number): number {
    const note = this.#room.notes.read(FADER);
    const to = Number(note?.work ?? 0);
    const share = note ? Math.abs(1 - to - ease(Math.min(1, Math.max(0, clock - note.at / 1000) / SLIDES_IN))) : 0;
    this.#room.move("fader", placeFader(share));
    return share;
  }

  #turn(deck: number, on: Laid | null): void {
    const spot = DECK_SPOTS[deck]!;
    const title = on && writeRecording(on.recording);
    if (title !== this.#heard[deck]) {
      this.#heard[deck] = title;
      this.#room.show(`disc_${deck}`, on !== null);
      if (!on) this.#room.move(`arm_${deck}`, placeArm(spot, ARM.resting));
      else if (on.elapsed < ARM.seconds) this.#room.play(dropNeedle, spot);
    }
    if (!on) return;
    const { recording, elapsed } = on;
    const groove = ARM.first + (ARM.last - ARM.first) * ((elapsed % ARM.side) / ARM.side);
    this.#room.move(`disc_${deck}`, placeDisc(spot, elapsed * SPIN, labelOf(recording)));
    this.#room.move(`arm_${deck}`, placeArm(spot, ARM.resting + (groove - ARM.resting) * ease(Math.min(1, elapsed / ARM.seconds))));
  }

  #offer(deck: number, laid: readonly (Laid | null)[], share: number): void {
    const { notes } = this.#room;
    const [held, on, other] = [this.#hands.recording, laid[deck], laid[1 - deck]];
    const isLive = Math.round(share) === deck;
    const slide = { code: "KeyF", label: "F", verb: "Slide the sound over here", press: () => notes.write(FADER, `${deck}`) };
    const also = !isLive && (on || held) ? { also: slide } : {};
    if (held) {
      const press = () => {
        notes.write(noteOf(deck), writeRecording(held));
        if (on) this.#hands.take(on.recording);
        else this.#hands.empty();
        if (!other) notes.write(FADER, `${deck}`);
      };
      this.#room.offer({ at: DECK_SPOTS[deck]!, verb: `Play “${titleOf(held)}”`, press, ...also });
    } else if (on) {
      const press = () => {
        this.#hands.take(on.recording);
        notes.write(noteOf(deck), "");
      };
      this.#room.offer({ at: DECK_SPOTS[deck]!, verb: `Take “${titleOf(on.recording)}” off`, press, ...also });
    }
  }
}
