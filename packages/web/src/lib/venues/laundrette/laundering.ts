import type { Bench } from "@t3-office/protocol";
import * as THREE from "three";
import type { Vec } from "../../world/sculptor.ts";
import type { Guest, LiveRoom, Moment } from "../venue.ts";
import { type Chore, choreAt, DYE_NAMES, handOf, hangUp, type Held, heldIn, PILES, readRail, washIn, writeHeld } from "./chores.ts";
import { EMPTY_DRUM, pourSoap, putIn, readDrum, start, writeDrum } from "./drum.ts";
import { DYES } from "./dye.ts";
import { POWDERS } from "./palette.ts";
import { alwaysMoving, drumPieces, heldPiece, pileSpots, POWDER_NAMES, type Wash } from "./room.ts";
import { BAR, INSIDE, PORTHOLES, RAIL, WASHERS, WHEEL } from "./sizes.ts";
import { clunk, hum, pour, ready, rustle } from "./sounds.ts";
import { phaseAt } from "./washCycle.ts";

export const HANDS = 4;
const HUM_EVERY = 1.9;
const WHEEL_SPEED = 2.4;
const CARRY = { shoulder: -0.75, elbow: -0.95, inward: 0.2 } as const;
const VERBS: Readonly<Record<Chore, string>> = { throw: "Throw it in", pour: "Pour the soap in", start: "Start the wash", empty: "Take the wash out" };
const RINGS = { throw: rustle, pour, start: clunk, empty: rustle } as const;
const isUnderTheRail = ([across, , out]: Vec): boolean => Math.abs(across - RAIL.x) < RAIL.half + 0.5 && -out > RAIL.from && -out < RAIL.to;
const isInTheWheel = ([across, , out]: Vec): boolean => Math.abs(across - WHEEL.x) < WHEEL.radius * 0.8 && -out > INSIDE.back - WHEEL.house;

export class Laundering {
  readonly #room: LiveRoom;
  readonly #heard = new Map<string, number>();
  readonly #still = new Map<number, string>();
  readonly #left = new THREE.Vector3();
  readonly #right = new THREE.Vector3();
  #hummedAt = 0;
  #speed = 0;
  #run = 0;

  constructor(room: LiveRoom) {
    this.#room = room;
  }

  step({ dt, clock, guests, passers }: Moment): void {
    const { notes, move } = this.#room;
    const hands = Array.from({ length: HANDS }, (_, k) => notes.read(`hand${k}`));
    const drums = PORTHOLES.map((_, k) => notes.read(`drum${k}`));
    const people = [...guests, ...passers];
    const washes = drums.map(washIn);
    washes.forEach((wash, k) => this.#turn(k, drums[k]!, wash, clock));
    this.#speed += ((guests.some(({ at }) => isInTheWheel(at)) ? WHEEL_SPEED : 0) - this.#speed) * Math.min(1, dt * 1.5);
    this.#run += this.#speed * dt;
    for (const [name, piece] of Object.entries(alwaysMoving(clock, this.#run, people.map(({ at }) => at), readRail(notes.read("rail"))))) move(name, piece);
    hands.forEach((hand, k) => this.#carry(k, people.find(({ id }) => id === hand?.by), heldIn(hand, clock)));
    this.#hum(washes, clock);
    const you = guests.find(({ isYou }) => isYou);
    if (you) this.#serve(you, hands, drums, clock);
  }

  #turn(k: number, note: Bench | null, wash: Wash | null, clock: number): void {
    const { move, play } = this.#room;
    const { x, into, up } = PORTHOLES[k]!;
    const at: Vec = [x, up, -into];
    if (this.#isNews(`drum${k}`, note)) play(note!.work.startsWith("r") ? clunk : rustle, at);
    const isBusy = wash !== null && phaseAt(clock - wash.since) !== "done";
    const state = `${note?.at}`;
    if (!isBusy && this.#still.get(k) === state) return;
    if (isBusy) this.#still.delete(k);
    else this.#still.set(k, state);
    if (!isBusy && wash && clock - wash.since < 60) play(ready, at);
    for (const [name, piece] of Object.entries(drumPieces(k, wash, clock, note ? readDrum(note.work).load : []))) move(name, piece);
  }

  #hum(washes: readonly (Wash | null)[], clock: number): void {
    const running = washes.findIndex((wash) => wash !== null && phaseAt(clock - wash.since) !== "done");
    if (running < 0 || clock - this.#hummedAt < HUM_EVERY) return;
    this.#hummedAt = clock;
    this.#room.play(hum, [PORTHOLES[running]!.x, 1, -PORTHOLES[running]!.into]);
  }

  #carry(k: number, bearer: Guest | undefined, held: Held | null): void {
    const { move, bend, inRoom } = this.#room;
    if (!bearer || !held) return move(`hold${k}`, heldPiece(null, [0, 0, 0], 0));
    bend(bearer, ({ leftArm, rightArm, leftElbow, rightElbow, leftHand, rightHand }) => {
      leftArm.rotation.set(CARRY.shoulder, 0, CARRY.inward);
      rightArm.rotation.set(CARRY.shoulder, 0, -CARRY.inward);
      for (const elbow of [leftElbow, rightElbow]) elbow.rotation.set(CARRY.elbow, 0, 0);
      for (const hand of [leftHand, rightHand]) hand.updateWorldMatrix(true, false);
      const middle = leftHand.getWorldPosition(this.#left).add(rightHand.getWorldPosition(this.#right)).multiplyScalar(0.5);
      move(`hold${k}`, heldPiece(held, inRoom(middle), bearer.facing));
    });
  }

  #serve(you: Guest, hands: readonly (Bench | null)[], drums: readonly (Bench | null)[], clock: number): void {
    const { notes, offer } = this.#room;
    const hand = handOf(you.id, hands, clock);
    if (hand === null) return;
    const mine = hands[hand];
    const held = mine?.by === you.id ? heldIn(mine, clock) : null;
    const hold = (next: Held | null) => notes.write(`hand${hand}`, writeHeld(next));
    if (held?.kind === "wash") {
      if (isUnderTheRail(you.at)) {
        offer({
          at: you.at,
          verb: "Hang it on the rail",
          press: () => {
            notes.write("rail", hangUp(readRail(notes.read("rail")), held.color));
            hold(null);
          },
        });
      }
      return;
    }
    if (held === null) {
      const spots = pileSpots(this.#room.room.doorX);
      PILES.forEach((dyes, i) => {
        const [across, into] = spots[i]!;
        const taken = Number(notes.read(`pile${i}`)?.work ?? 0);
        const dye = dyes[taken % dyes.length]!;
        offer({
          at: [across, 0.5, -into],
          verb: `Take something ${DYE_NAMES[dye]}`,
          press: () => {
            notes.write(`pile${i}`, `${(taken + 1) % dyes.length}`);
            hold({ kind: "piece", dye });
          },
        });
      });
      POWDERS.forEach((_, powder) => offer({ at: [BAR.x + (powder - 1) * 0.55, 1, -(INSIDE.back - BAR.out - 0.35)], verb: `Take a scoop of ${POWDER_NAMES[powder]} soap`, press: () => hold({ kind: "soap", powder }) }));
    }
    for (let column = 0; column < WASHERS.columns; column += 1) {
      const chores = [column, column + WASHERS.columns].flatMap((k) => {
        const chore = choreAt(drums[k]!, held, clock);
        return chore ? [{ k, chore }] : [];
      });
      const next = chores.find(({ chore }) => chore === "empty") ?? chores.find(({ k }) => drums[k]?.work.length! > 2) ?? chores[0];
      if (next) this.#offerChore(next.k, next.chore, held, drums[next.k]!, hold);
    }
  }

  #offerChore(k: number, chore: Chore, held: Held | null, note: Bench | null, hold: (held: Held | null) => void): void {
    const { notes, offer, play } = this.#room;
    const { x, into, up } = PORTHOLES[k]!;
    const drum = note ? readDrum(note.work) : EMPTY_DRUM;
    const at: Vec = [x, up, -into];
    offer({
      at,
      verb: VERBS[chore],
      press: () => {
        play(RINGS[chore], at);
        if (chore === "throw" && held?.kind === "piece") notes.write(`drum${k}`, writeDrum(putIn(drum, held.dye)));
        if (chore === "pour") notes.write(`drum${k}`, writeDrum(pourSoap(drum)));
        if (chore === "start") return notes.write(`drum${k}`, writeDrum(start(drum)));
        if (chore === "empty") notes.write(`drum${k}`, writeDrum(EMPTY_DRUM));
        hold(chore === "empty" ? { kind: "wash", color: washIn(note)!.dyed } : null);
      },
    });
  }

  #isNews(name: string, note: Bench | null): boolean {
    const [before, now] = [this.#heard.get(name), note?.at ?? 0];
    this.#heard.set(name, now);
    return before !== undefined && now > before;
  }
}
