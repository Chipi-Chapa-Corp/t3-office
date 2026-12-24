import * as THREE from "three";
import { type Placement, toLocalSpot, toWorldSpot } from "../../world/plan.ts";
import { above, awayFrom, type Choice, type Egg, type EggFrame, type Hud, isNear, type Lot, type Offer, speedOf, type Spot, type Stage } from "../egg.ts";
import { SNITCH } from "../joints.ts";
import { CLANG, HOGWARTS_CHIME, SNATCHED, WINGS } from "../sounds.ts";
import { EGG_SPOTS } from "../spots.ts";

const HOUSES = [
  { name: "GRYFFINDOR", motto: "Daring, nerve, and chivalry", colors: [0xd92626, 0xf4c430], css: "#e2574c" },
  { name: "SLYTHERIN", motto: "Ambition and cunning, shipped in stealth", colors: [0x1f8a4c, 0xc8d2dc], css: "#4fbf80" },
  { name: "RAVENCLAW", motto: "Wit beyond measure", colors: [0x2663c9, 0xd49a4a], css: "#6f9bee" },
  { name: "HUFFLEPUFF", motto: "Loyal, patient, and always reviews your PRs", colors: [0xf4c430, 0x22252c], css: "#f4c430" },
] as const;

const QUESTIONS = [
  { ask: "Production is on fire. You", answers: ["run in with a hotfix", "find out who will owe you", "read every log first", "bring everybody tea and stay"] },
  { ask: "You find a door that was not there yesterday. You", answers: ["open it", "tell nobody and come back alone", "study the hinges", "knock politely"] },
  { ask: "What do you want to be remembered for?", answers: ["being brave", "winning", "being right", "being kind"] },
  { ask: "The goose has stolen your sandwich. You", answers: ["chase it", "steal its bell", "wonder how it planned that", "let it have lunch"] },
] as const;

const HOUSE = "house";
const CUP = "house-cup-";
const { reach: REACH, up: UP } = EGG_SPOTS.sorting_hat_stand;
const WALL = { half: 0.62, front: 1.35, behind: -1.7, fast: 8.5 } as const;
const FLIES_FOR = 75;
const POINTS = { snitch: 150, wall: 5 } as const;
const SOULS = 400;
const FEELS_YOU = 4.5;
const CATCHES = { reach: 1.5, up: 1.7 } as const;
const DARTS = { most: 4, seconds: 0.55, pace: 16, rests: 1.3 } as const;
const HUMS_EVERY = 0.42;
const RANGE = 13;

const rotated = (from: number, answer: number, question: number) => (from + answer + question) % HOUSES.length;

export class School implements Egg {
  readonly #stage: Stage;
  readonly #lot: Lot;
  readonly #hat: Placement | undefined;
  readonly #wall: Placement;
  readonly #votes: number[] = [];
  #isAsking = false;
  #isByTheHat = false;
  #offers: readonly Offer[] = [];
  #freedAt: number | null = null;
  #snitch = new THREE.Vector3();
  #dart = { until: 0, left: DARTS.most as number, x: 0, z: 0 };
  #tiredUntil = 0;
  #hummed = 0;
  #clock = 0;
  #bonkedAt = 0;

  constructor(stage: Stage, lot: Lot, wall: Placement, hat: Placement | undefined) {
    [this.#stage, this.#lot, this.#wall, this.#hat] = [stage, lot, wall, hat];
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get choices(): readonly Choice[] {
    return this.#isAsking ? HOUSES.map((_, answer) => ({ digit: answer + 1, press: () => this.#answer(answer) })) : [];
  }

  get hud(): Hud | null {
    if (this.#isAsking) {
      const question = this.#votes.length;
      const { ask, answers } = QUESTIONS[question]!;
      return { title: ask, lines: HOUSES.map((_, i) => ({ key: String(i + 1), text: answers[rotated(0, i, question)]! })) };
    }
    if (this.#freedAt !== null) return { title: "Catch it", lines: [{ text: "It tires after a few darts. Listen for the wings" }], bars: [{ label: "Before it is gone", share: 1 - (this.#clock - this.#freedAt) / FLIES_FOR, color: "#f7d046" }] };
    if (!this.#isByTheHat || !this.#house) return null;
    const points = HOUSES.map((_, i) => this.#pointsOf(i));
    const most = Math.max(1, ...points);
    return { title: "The house cup", bars: HOUSES.map(({ name, css }, i) => ({ label: `${name} ${points[i]}`, share: points[i]! / most, color: css })) };
  }

  step(frame: EggFrame): void {
    const { clock, you } = frame;
    this.#clock = clock;
    this.#isByTheHat = this.#hat !== undefined && isNear(you, this.#hat, REACH);
    if (!this.#isByTheHat) this.#isAsking = false;
    this.#offers = this.#hat && this.#isByTheHat && !this.#isAsking ? [{ at: above(this.#hat, UP), reach: REACH, verb: this.#house ? "Ask the hat again" : "Put on the hat", press: () => this.#ask() }] : [];
    this.#runAtTheWall(frame);
    if (this.#freedAt !== null) this.#fly(frame, this.#freedAt);
    this.#draw();
  }

  get #house(): (typeof HOUSES)[number] | null {
    const known = this.#stage.memory.read(HOUSE);
    return known === null ? null : HOUSES[Number(known)]!;
  }

  #pointsOf(house: number): number {
    return Number(this.#stage.notes.read(`${CUP}${house}`)?.work ?? 0);
  }

  #score(points: number): void {
    const house = this.#stage.memory.read(HOUSE);
    if (house !== null) this.#stage.notes.write(`${CUP}${house}`, String(this.#pointsOf(Number(house)) + points));
  }

  #ask(): void {
    this.#votes.length = 0;
    this.#isAsking = true;
    this.#stage.play(HOGWARTS_CHIME, this.#hat!);
  }

  #answer(answer: number): void {
    this.#votes.push(rotated(0, answer, this.#votes.length));
    if (this.#votes.length < QUESTIONS.length) return;
    this.#isAsking = false;
    const counted = HOUSES.map((_, house) => this.#votes.filter((vote) => vote === house).length);
    const best = Math.max(...counted);
    const chosen = this.#votes.findLast((vote) => counted[vote] === best)!;
    const { name, motto, colors } = HOUSES[chosen]!;
    this.#stage.memory.write(HOUSE, String(chosen));
    this.#stage.play(HOGWARTS_CHIME, this.#hat!);
    this.#stage.burst(above(this.#hat!, 1.2), 28, colors);
    this.#stage.say(`${name}!`, motto);
  }

  #runAtTheWall({ you, clock }: EggFrame): void {
    if (!you || !isNear(you, this.#wall, 3) || clock - this.#bonkedAt < 3) return;
    const { across, out } = toLocalSpot(this.#wall, you.x, you.z);
    if (Math.abs(across) > WALL.half || out < 0 || out > WALL.front) return;
    const towards = -(you.vx * Math.sin(this.#wall.rotY) + you.vz * Math.cos(this.#wall.rotY));
    if (towards > WALL.fast && speedOf(you) * 0.85 < towards) {
      this.#bonkedAt = clock;
      this.#stage.put(toWorldSpot(this.#wall, across, WALL.behind));
      this.#stage.play(HOGWARTS_CHIME, this.#wall);
      this.#stage.burst(above(this.#wall, 1.3), 30, [0xf4c430, 0xfff5c0, 0xd92626]);
      this.#score(POINTS.wall);
      this.#stage.say("PLATFORM 9¾", this.#freedAt === null ? "Something small and golden came through with you" : "Best do it at a bit of a run");
      if (this.#freedAt === null) this.#free(clock);
    } else if (towards > WALL.fast * 0.45) {
      this.#bonkedAt = clock;
      this.#stage.play(CLANG, this.#wall);
      this.#stage.fling({ x: Math.sin(this.#wall.rotY) * 3, y: 2.6, z: Math.cos(this.#wall.rotY) * 3 });
      this.#stage.say("THE BARRIER IS SHUT", "You hesitated, and bricks can tell");
    }
  }

  #free(clock: number): void {
    this.#freedAt = clock;
    this.#snitch.set(this.#wall.x, this.#wall.y + 2, this.#wall.z);
    this.#dart = { until: 0, left: DARTS.most, x: 0, z: 0 };
  }

  #fly({ clock, dt, you }: EggFrame, freedAt: number): void {
    const age = clock - freedAt;
    if (age > FLIES_FOR) {
      this.#freedAt = null;
      this.#stage.say("GONE", "Seekers are not made in a day");
      return;
    }
    const at = this.#snitch;
    if (clock - this.#hummed > HUMS_EVERY) {
      this.#hummed = clock;
      this.#stage.play(WINGS, at, 22);
    }
    const isTired = clock < this.#tiredUntil;
    if (you && !isTired && clock > this.#dart.until && awayFrom(you, at) < FEELS_YOU) this.#flee(you, clock);
    const isDarting = clock < this.#dart.until;
    const wander = { x: this.#wall.x + Math.sin(age * 0.41) * RANGE * 0.7 + Math.sin(age * 1.3) * 2, z: this.#wall.z - RANGE * 0.6 + Math.cos(age * 0.33) * RANGE * 0.6 };
    if (isDarting) at.set(at.x + this.#dart.x * dt, at.y, at.z + this.#dart.z * dt);
    else if (!isTired) at.set(at.x + (wander.x - at.x) * dt * 0.9, at.y, at.z + (wander.z - at.z) * dt * 0.9);
    const height = this.#lot.groundAt(at.x, at.z) + (isTired ? 1.3 : 1.9) + Math.sin(age * 4.2) * 0.25;
    at.y += (height - at.y) * Math.min(1, dt * 4);
    if (isNear(you, at, CATCHES.reach) && Math.abs(you.y + 1.2 - at.y) < CATCHES.up) this.#offers = [{ at: above(at, 0.4), reach: CATCHES.reach + 0.6, verb: "Catch it", press: () => this.#catch() }, ...this.#offers];
  }

  #flee(from: Spot, clock: number): void {
    if (this.#dart.left === 0) {
      this.#tiredUntil = clock + DARTS.rests;
      this.#dart.left = DARTS.most;
      return;
    }
    const heading = Math.atan2(this.#snitch.x - from.x, this.#snitch.z - from.z) + (Math.random() - 0.5) * 1.6;
    this.#dart = { until: clock + DARTS.seconds, left: this.#dart.left - 1, x: Math.sin(heading) * DARTS.pace, z: Math.cos(heading) * DARTS.pace };
  }

  #catch(): void {
    this.#freedAt = null;
    this.#stage.play(SNATCHED, this.#snitch);
    this.#stage.burst(this.#snitch, 26, [0xf7d046, 0xfffdf2]);
    this.#stage.purse.earn(SOULS, this.#snitch);
    this.#score(POINTS.snitch);
    this.#stage.say(this.#house ? `${POINTS.snitch} POINTS TO ${this.#house.name}` : "CAUGHT", this.#house ? "The cup hears about it" : "But for which house? Find the hat");
  }

  #draw(): void {
    const { troupe } = this.#stage;
    const { x, y, z } = this.#snitch;
    const ball = new THREE.Matrix4().makeRotationY(this.#clock * 2.1).setPosition(x, y, z);
    const flap = Math.sin(this.#clock * 46) * 0.65;
    const wing = (side: 1 | -1) => ball.clone().multiply(new THREE.Matrix4().makeRotationZ(flap * side).setPosition(SNITCH.root[0] * side, SNITCH.root[1], SNITCH.root[2]));
    const isOut = this.#freedAt !== null;
    troupe.show("snitch", isOut ? ball : null);
    troupe.show("snitch_wing_left", isOut ? wing(1) : null);
    troupe.show("snitch_wing_right", isOut ? wing(-1) : null);
  }
}
