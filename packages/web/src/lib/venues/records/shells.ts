import type { LiveRoom, Moment } from "../venue.ts";
import { before, SHELLS, standsAt } from "./layout.ts";
import { flickSleeve } from "./noises.ts";
import { titleOf } from "./recording.ts";
import { Turntable } from "./turntable.ts";
import { ALBUMS, TABLE } from "./sizes.ts";

const UNDER = 0.8;
const ROOM_FROM_INSIDE = 0.1;

export class ListeningShells {
  readonly #room: LiveRoom;
  readonly #turntable: Turntable;
  readonly #chosen = SHELLS.map((_, i) => i * 3 + 1);
  #since = 0;
  #under: number | null = null;

  constructor(room: LiveRoom) {
    this.#room = room;
    this.#turntable = new Turntable(room);
  }

  step({ clock, guests }: Moment): number {
    const you = guests.find(({ isYou, seat }) => isYou && !seat);
    const under = you ? SHELLS.findIndex(({ at }) => standsAt(you, before(at, -Math.PI / 2, UNDER))) : -1;
    if (under !== this.#under) [this.#under, this.#since] = [under, clock];
    if (!you || under < 0) {
      this.#turntable.lift();
      return 1;
    }
    const recording = { kind: "album", album: ALBUMS[this.#chosen[under]!]! } as const;
    const [across, , out] = SHELLS[under]!.at;
    this.#turntable.play(recording, clock - this.#since, 1, you.at);
    this.#room.offer({
      at: [across - 0.3, TABLE.shell + 0.3, out],
      verb: `“${titleOf(recording)}”, next one`,
      press: () => {
        this.#chosen[under] = (this.#chosen[under]! + 1) % ALBUMS.length;
        this.#since = clock;
        this.#room.play(flickSleeve, you.at);
      },
    });
    return ROOM_FROM_INSIDE;
  }
}
