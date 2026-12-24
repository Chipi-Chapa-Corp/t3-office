import { ease } from "../openness.ts";
import type { Vec } from "../../world/sculptor.ts";
import type { Guest, LiveRoom, Moment, Piece } from "../venue.ts";
import { birdAt, FEATHERS, isBedtime } from "./birds.ts";
import { turnAt } from "./clockwork.ts";
import type { Hands } from "./hands.ts";
import type { Manners } from "./manners.ts";
import { chirp } from "./noises.ts";
import { ROOM } from "./sizes.ts";
import { awayFrom, type Bend, blinkAt, breathAt, perform, settle, Ticker, troupe } from "./stage.ts";
import { lerp } from "./stroll.ts";

const COMES_TO_HAND = 3;
const TRUSTS_AFTER = 2.5;
const FLIES_OVER = 0.8;
const SCATTERS = 2;
const SHOULDER = { up: 1.55, out: 0.21 } as const;
const SIZE = 1.3;
const SINGS_EVERY = 13;
const SPREAD: Vec = [1, 1, 1];
const SHUT: Bend = { size: [1, 0.12, 1] };
const TUCKED: Vec = [0.001, 0.001, 0.001];

export const ON_THE_WING: Record<string, Piece> = troupe("bird", FEATHERS.map((tint) => ({ body: { asset: "budgie", tint }, head: { asset: "budgie_head" }, eyes: { asset: "budgie_eyes" }, folded: { asset: "budgie_folded" }, left: { asset: "budgie_left" }, right: { asset: "budgie_right" } })));

function perchOn(guest: Guest, [x, up, z]: Vec, nth: number): Vec {
  if (nth === 0) return [x, up + 0.13, z];
  const side = nth === 1 ? 1 : -1;
  return [guest.at[0] + Math.cos(guest.facing) * side * SHOULDER.out, guest.at[1] + SHOULDER.up, guest.at[2] - Math.sin(guest.facing) * side * SHOULDER.out];
}

export class Flock {
  readonly #room: LiveRoom;
  readonly #hands: Hands;
  readonly #manners: Manners;
  readonly #tamed = FEATHERS.map((): { share: number; at: Vec } => ({ share: 0, at: [0, 0, 0] }));
  readonly #frights = FEATHERS.map(() => 0);
  readonly #songs = new Ticker();

  constructor(room: LiveRoom, hands: Hands, manners: Manners) {
    this.#room = room;
    this.#hands = hands;
    this.#manners = manners;
  }

  step({ clock, hour, dt, guests }: Moment): void {
    const isAsleep = isBedtime(hour);
    const friend = isAsleep ? undefined : guests.find((guest) => !guest.seat && this.#hands.heldBy(guest) === "seeds" && this.#manners.stillFor(guest) > TRUSTS_AFTER);
    for (const i of FEATHERS.keys()) {
      const wild = birdAt(i, clock, hour);
      const tamed = this.#tamed[i]!;
      const isComing = friend !== undefined && i < COMES_TO_HAND;
      if (isComing) tamed.at = perchOn(friend, this.#hands.palmOf(friend), i);
      tamed.share = Math.min(1, Math.max(0, tamed.share + ((isComing ? 1 : -1) * dt) / FLIES_OVER));
      const isStartled = !isAsleep && guests.some((guest) => this.#manners.isRushing(guest) && awayFrom(guest.at, wild.at) < SCATTERS);
      const fright = settle(this.#frights[i]!, isStartled ? 1 : 0, isStartled ? 6 : 0.9, dt);
      this.#frights[i] = fright;
      const [x, up, z] = lerp(wild.at, tamed.at, ease(tamed.share));
      const isCrossing = tamed.share > 0 && tamed.share < 1;
      const flap = Math.max(wild.flap, isCrossing ? 1 : 0, fright > 0.06 ? 1 : 0);
      const [round, wide] = [clock * 3.4 + i * 1.3, fright * 0.8];
      const at: Vec = [
        Math.min(ROOM.w / 2 - 0.2, x + Math.sin(round) * wide),
        Math.min(ROOM.height - 0.25, up + Math.sin(tamed.share * Math.PI) * 0.35 + fright * 0.9),
        Math.min(-0.25, z + Math.cos(round) * wide),
      ];
      const heading = tamed.share > 0.5 && friend ? friend.facing : fright > 0.2 ? round + Math.PI / 2 : wild.look + Math.sin(Math.floor(clock * 0.7 + i) * 2.4) * 0.6 * (1 - flap);
      this.#draw(i, at, heading, flap, clock, isAsleep);
    }
    if (!isAsleep && this.#songs.isNext(turnAt(clock, SINGS_EVERY).count)) this.#room.play(chirp, birdAt(0, clock, hour).at);
  }

  #draw(i: number, at: Vec, heading: number, flap: number, clock: number, isAsleep: boolean): void {
    const beat = Math.sin(clock * 34 + i) * 0.95 * flap;
    const fold = 1 - flap;
    const peck = Math.max(0, Math.sin(clock * 1.7 + i * 2.1) - 0.72) * 2.4 * fold;
    const look: Vec = isAsleep ? [0.2, 2.5, 0] : [peck, Math.sin(Math.floor(clock * 1.6 + i * 0.7) * 3.1) * 0.7 * fold, 0];
    perform(this.#room, `bird_${i}`, "bird", { at, heading, pitch: flap * 0.5, size: SIZE }, {
      head: { turn: look },
      body: breathAt(clock * 1.7, i, 0.022),
      eyes: isAsleep ? SHUT : blinkAt(clock, i + 9),
      folded: { size: flap > 0 ? TUCKED : SPREAD },
      left: { turn: [0, 0, -beat], size: flap > 0 ? SPREAD : TUCKED },
      right: { turn: [0, 0, beat], size: flap > 0 ? SPREAD : TUCKED },
    });
  }
}
