import * as THREE from "three";
import { turnBetween } from "../../gait3d.ts";
import { above, awayFrom, type Egg, type EggFrame, headingTo, type Hud, isNear, type Lot, type Offer, speedOf, type Spot, type Stage, type You } from "../egg.ts";
import { GOOSE } from "../joints.ts";
import { BELL, GOOSE_HONK, HISS, WIN } from "../sounds.ts";

const NOTICES = 10;
const HEARS = { within: 5.5, above: 8 } as const;
const CREEPS_BELOW = 0.7;
const REACH = 1.5;
const TOUCHES = 0.95;
const PACE = { stroll: 0.7, charge: 12.2, chase: 12.6 } as const;
const CHARGES_FOR = 3;
const GETS_AWAY_AFTER = 25;
const STUNNED_FOR = 0.9;
const SOULS = 300;
const TURNS = 9;
const STRIDE = { stroll: 7, run: 19 } as const;
const COLLAR = [0, 0.12, 0.03] as const;
const FEATHERS = [0xffffff, 0xf4f1e8, 0xf2c94c] as const;

type Mood = "pecks" | "watches" | "charges" | "chases";

const LASTS: Readonly<Record<"pecks" | "watches", readonly [number, number]>> = { pecks: [1.1, 2.4], watches: [1, 2.1] };

const FORWARD = new THREE.Vector3(0, 0, 1);

export class Goose implements Egg {
  readonly #stage: Stage;
  readonly #lot: Lot;
  readonly #home: Spot;
  readonly #around: number;
  #at: { x: number; y: number; z: number };
  #turn = 0;
  #mood: Mood = "pecks";
  #until = 0;
  #hasBell = true;
  #isBellGone = false;
  #stride = 0;
  #pose = { neck: 0, head: 0, wings: 0, beak: 0 };
  #offers: readonly Offer[] = [];
  #isWatched = false;
  #clock = 0;

  constructor(stage: Stage, lot: Lot, pond: Spot, around: number) {
    [this.#stage, this.#lot, this.#home, this.#around] = [stage, lot, pond, around];
    this.#at = { x: pond.x + around, y: pond.y, z: pond.z };
  }

  get offers(): readonly Offer[] {
    return this.#offers;
  }

  get hud(): Hud | null {
    if (!this.#isWatched) return null;
    const left = this.#until - this.#clock;
    return {
      title: "To do",
      lines: [
        { text: "Creep up while it looks away", isDone: !this.#hasBell },
        { text: "Take the bell off its neck", isDone: !this.#hasBell },
        { text: this.#mood === "chases" ? `Get away with it, ${Math.ceil(left)} s` : "Get away with it", isDone: this.#isBellGone },
      ],
    };
  }

  step({ clock, dt, you }: EggFrame): void {
    this.#clock = clock;
    const away = you ? awayFrom(you, this.#at) : Infinity;
    this.#isWatched = away < NOTICES * 1.4 || this.#mood === "chases";
    if (this.#mood === "charges" || this.#mood === "chases") this.#pursue(you!, clock, dt);
    else this.#graze(you, away, clock, dt);
    this.#offers = this.#mood === "pecks" && this.#hasBell && isNear(you, this.#at, REACH) ? [{ at: above(this.#at, 1.1), reach: REACH, verb: "Take the bell", press: () => this.#rob(clock) }] : [];
    this.#draw(clock, dt);
  }

  fell(): void {
    if (this.#mood === "chases") this.#calm(this.#clock, true);
  }

  #graze(you: You | null, away: number, clock: number, dt: number): void {
    if (clock > this.#until) {
      this.#mood = this.#mood === "pecks" ? "watches" : "pecks";
      const [least, most] = LASTS[this.#mood as "pecks" | "watches"];
      this.#until = clock + least + Math.random() * (most - least);
      if (this.#isBellGone && away > NOTICES) [this.#hasBell, this.#isBellGone] = [true, false];
      if (this.#mood === "watches" && away < NOTICES) this.#stage.play(GOOSE_HONK, this.#at);
    }
    if (this.#mood === "watches") {
      if (you && away < NOTICES) this.#face(headingTo(this.#at, you), dt);
    } else {
      const angle = Math.atan2(this.#at.z - this.#home.z, this.#at.x - this.#home.x) + 0.35;
      const next = { x: this.#home.x + Math.cos(angle) * this.#around, z: this.#home.z + Math.sin(angle) * this.#around };
      this.#face(headingTo(this.#at, next), dt);
      this.#walk(PACE.stroll, dt);
    }
    if (!you || !this.#hasBell) return;
    const speed = speedOf(you);
    const isSeen = this.#mood === "watches" && away < NOTICES && speed > CREEPS_BELOW && Math.abs(turnBetween(this.#turn, headingTo(this.#at, you))) < 1.1;
    const isHeard = away < HEARS.within && speed > HEARS.above;
    if (!isSeen && !isHeard) return;
    [this.#mood, this.#until] = ["charges", clock + CHARGES_FOR];
    this.#stage.play(HISS, this.#at);
    this.#stage.play(GOOSE_HONK, this.#at);
  }

  #pursue(you: You | null, clock: number, dt: number): void {
    if (!you || clock > this.#until) {
      if (this.#mood === "chases" && you) {
        this.#isBellGone = true;
        this.#stage.play(WIN, you);
        this.#stage.purse.earn(SOULS, you);
        this.#stage.say("IT IS A LOVELY DAY", "and the bell is yours");
      }
      this.#calm(clock, false);
      return;
    }
    this.#face(headingTo(this.#at, you), dt);
    if (this.#mood === "chases" && this.#until - clock > GETS_AWAY_AFTER - STUNNED_FOR) return;
    this.#walk(PACE[this.#mood === "chases" ? "chase" : "charge"], dt);
    if (Math.random() < dt * 0.9) this.#stage.play(GOOSE_HONK, this.#at);
    if (awayFrom(you, this.#at) > TOUCHES || you.isUp) return;
    const heading = headingTo(this.#at, you);
    this.#stage.fling({ x: Math.sin(heading) * 4, y: 3.4, z: Math.cos(heading) * 4 });
    this.#stage.burst(above(you, 0.9), 14, FEATHERS);
    this.#stage.play(GOOSE_HONK, this.#at);
    this.#calm(clock, this.#mood === "chases");
  }

  #rob(clock: number): void {
    this.#hasBell = false;
    [this.#mood, this.#until] = ["chases", clock + GETS_AWAY_AFTER];
    this.#stage.play(BELL, this.#at);
    this.#stage.play(GOOSE_HONK, this.#at);
    this.#stage.say("HONK!", "Peace was never an option. Run!");
  }

  #calm(clock: number, hasItBack: boolean): void {
    if (hasItBack) {
      this.#hasBell = true;
      this.#stage.play(BELL, this.#at);
      this.#stage.say("HONK", "The bell is back where it belongs");
    }
    [this.#mood, this.#until] = ["pecks", clock + LASTS.pecks[1]];
  }

  #face(heading: number, dt: number): void {
    this.#turn += turnBetween(this.#turn, heading) * Math.min(1, dt * TURNS);
  }

  #walk(pace: number, dt: number): void {
    const step = (turn: number) => ({ x: this.#at.x + Math.sin(this.#turn + turn) * pace * dt, z: this.#at.z + Math.cos(this.#turn + turn) * pace * dt });
    const free = [0, 0.7, -0.7, 1.4, -1.4].map(step).find(({ x, z }) => this.#lot.isFree(x, z));
    if (!free) return;
    this.#at = { ...free, y: this.#lot.groundAt(free.x, free.z) };
    this.#stride += dt * (pace > 2 ? STRIDE.run : STRIDE.stroll);
  }

  #draw(clock: number, dt: number): void {
    const { troupe } = this.#stage;
    const isAngry = this.#mood === "charges" || this.#mood === "chases";
    const isPecking = this.#mood === "pecks";
    const wanted = isAngry ? { neck: 1.05, head: -0.9, wings: 1, beak: 0.5 } : isPecking ? { neck: 1.9 + Math.sin(clock * 7) * 0.12, head: -0.7, wings: 0, beak: Math.max(0, Math.sin(clock * 9)) * 0.2 } : { neck: 0, head: 0, wings: 0, beak: 0 };
    const follow = Math.min(1, dt * 8);
    this.#pose = { neck: this.#pose.neck + (wanted.neck - this.#pose.neck) * follow, head: wanted.head, wings: this.#pose.wings + (wanted.wings - this.#pose.wings) * follow, beak: wanted.beak };
    const waddle = Math.sin(this.#stride) * 0.09;
    const body = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, this.#turn, waddle, "YXZ")).setPosition(this.#at.x, this.#at.y + Math.abs(Math.sin(this.#stride)) * 0.025, this.#at.z);
    const joint = ([x, y, z]: readonly [number, number, number], turn: THREE.Euler, parent = body) => parent.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(turn).setPosition(x, y, z));
    const neck = joint(GOOSE.neck, new THREE.Euler(this.#pose.neck, 0, 0));
    const beat = this.#pose.wings * Math.sin(clock * 22) * 0.45;
    troupe.show("goose", body);
    troupe.show("goose_neck", neck);
    troupe.show("goose_beak_low", joint(GOOSE.beak, new THREE.Euler(this.#pose.beak, 0, 0), neck));
    troupe.show("goose_bell", this.#hasBell ? joint(COLLAR, new THREE.Euler(-this.#pose.neck, 0, 0), neck) : null);
    for (const [side, name] of [[1, "left"], [-1, "right"]] as const) {
      const [x, y, z] = GOOSE.shoulder;
      const [pitch, yaw, roll] = GOOSE.spread;
      const open = new THREE.Quaternion().slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw * side, roll * side)), this.#pose.wings).premultiply(new THREE.Quaternion().setFromAxisAngle(FORWARD, side * beat));
      troupe.show(`goose_wing_${name}`, body.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(open).setPosition(x * side, y, z)));
      const [hipX, hipY, hipZ] = GOOSE.hip;
      troupe.show(`goose_leg_${name}`, joint([hipX * side, hipY, hipZ], new THREE.Euler(Math.sin(this.#stride) * side * 0.55, 0, -waddle)));
    }
  }
}
