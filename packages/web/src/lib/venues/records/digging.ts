import * as THREE from "three";
import type { LiveRoom, Moment, Piece } from "../venue.ts";
import { Crate } from "./crate.ts";
import type { Hands } from "./hands.ts";
import { before, BINS, type FilledBin, IN_REACH, standsAt } from "./layout.ts";
import { flickSleeve } from "./noises.ts";
import { type Recording, titleOf, writeRecording } from "./recording.ts";
import { sleeveOf } from "./sizes.ts";

const nameOf = (bin: number, sleeve: number) => `bin_${bin}_${sleeve}`;
const LIFTED = 0.42;
const FROM_THE_WALL = 0.62;

export const IN_THE_BINS: Record<string, Piece> = Object.fromEntries(BINS.flatMap(({ at, turn, albums }, bin) => albums.map((album, i) => [nameOf(bin, i), { asset: sleeveOf(album), at, turn }])));

export const same = (one: Recording | null, other: Recording) => one !== null && writeRecording(one) === writeRecording(other);

export function offerSleeve(hands: Hands, recording: Recording): { readonly verb: string; press(): void } {
  return same(hands.recording, recording)
    ? { verb: `Put “${titleOf(recording)}” back`, press: () => hands.empty() }
    : { verb: `Take “${titleOf(recording)}”`, press: () => hands.take(recording) };
}

class DugBin {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #index: number;
  readonly #bin: FilledBin;
  readonly #crate: Crate;
  readonly #inRoom: THREE.Matrix4;
  readonly #stand: ReturnType<typeof before>;
  readonly #sleeve = new THREE.Matrix4();

  constructor(room: LiveRoom, hands: Hands, index: number) {
    this.#room = room;
    this.#hands = hands;
    this.#index = index;
    this.#bin = BINS[index]!;
    this.#crate = new Crate(this.#bin.albums.length);
    this.#inRoom = new THREE.Matrix4().makeRotationY(this.#bin.turn).setPosition(...this.#bin.at);
    this.#stand = before(this.#bin.at, this.#bin.turn);
    this.#lay();
  }

  step({ dt, guests }: Moment): void {
    const wanted = Number(this.#room.notes.read(`bin-${this.#index}`)?.work ?? 0) % this.#bin.albums.length;
    if (wanted !== this.#crate.inView) {
      this.#crate.turnTo(wanted);
      this.#room.play(flickSleeve, this.#bin.at);
    }
    const diggers = guests.filter((guest) => !guest.seat && standsAt(guest, this.#stand));
    this.#crate.attend(diggers.length > 0);
    if (this.#crate.step(dt)) this.#lay();
    if (diggers.some(({ isYou }) => isYou)) this.#offer();
  }

  #offer(): void {
    const { at: [across, up, out], albums } = this.#bin;
    const next = this.#crate.after();
    this.#room.offer({
      at: [across, up + LIFTED, out],
      verb: next === 0 ? "Back to the first" : "Next record",
      also: { code: "KeyF", label: "F", ...offerSleeve(this.#hands, { kind: "album", album: albums[this.#crate.inView]! }) },
      press: () => this.#room.notes.write(`bin-${this.#index}`, `${next}`),
    });
  }

  #lay(): void {
    this.#bin.albums.forEach((_, i) => this.#room.pose(nameOf(this.#index, i), this.#crate.poseOf(i, this.#sleeve).premultiply(this.#inRoom)));
  }
}

export class Digging {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #bins: readonly DugBin[];

  constructor(room: LiveRoom, hands: Hands) {
    this.#room = room;
    this.#hands = hands;
    this.#bins = BINS.map((_, i) => new DugBin(room, hands, i));
  }

  step(moment: Moment): void {
    for (const bin of this.#bins) bin.step(moment);
    const you = moment.guests.find(({ isYou, seat }) => isYou && !seat);
    const hung = you && IN_REACH.find(({ at }) => Math.abs(at[0] - you.at[0]) < 0.2 && standsAt(you, before(at, 0, FROM_THE_WALL)));
    if (hung) this.#room.offer({ at: hung.at, ...offerSleeve(this.#hands, { kind: "album", album: hung.album }) });
  }
}
