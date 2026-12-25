import * as THREE from "three";
import { EYE_HEIGHT, LASH_HEIGHT } from "./anatomy.ts";
import { Attention, type Glance, type Neighbour } from "./attention.ts";
import type { Skeleton } from "./skeleton.ts";

const BLINK = { seconds: 0.17, soonest: 1.8, spread: 4.4, twice: 0.18 } as const;
const DART = { soonest: 0.9, spread: 2.8, width: 0.28, height: 0.1 } as const;
const EYE = { widest: 0.55, highest: 0.25, share: 0.075 } as const;
const HEAD = { widest: 1.05, highest: 0.4, share: 0.85, pace: 5 } as const;
const SMILE_SECONDS = 1.6;
const SQUINT = 0.16;
const LID = { travel: LASH_HEIGHT * 2.2, lift: 0.005 } as const;

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const { clamp, lerp } = THREE.MathUtils;

export class Expression {
  readonly #skeleton: Skeleton;
  readonly #random: () => number;
  readonly #attention: Attention;
  #glance: Glance | null = null;
  #blink = Infinity;
  #untilBlink: number;
  #untilDart = 0;
  readonly #dart = { turn: 0, tilt: 0 };
  #pleasedFor = 0;
  #smile = 0;
  #voice = 0;
  #nod = 0;

  constructor(skeleton: Skeleton, random: () => number) {
    this.#skeleton = skeleton;
    this.#random = random;
    this.#attention = new Attention(random);
    this.#untilBlink = random() * BLINK.spread;
  }

  turnHead(dt: number, freedom: number, wander: Omit<Glance, "at">, nod: number): void {
    const { rotation } = this.#skeleton.head;
    const share = ease(HEAD.pace, dt);
    const { turn, tilt } = this.#glance ?? wander;
    rotation.x = lerp(rotation.x - this.#nod, clamp(tilt * HEAD.share, -HEAD.highest, HEAD.highest) * freedom, share) + nod;
    this.#nod = nod;
    rotation.y = lerp(rotation.y, clamp(turn * HEAD.share, -HEAD.widest, HEAD.widest) * freedom, share);
  }

  step(self: Neighbour, company: Iterable<Neighbour>, dt: number): void {
    this.#glance = self.isAsleep ? null : this.#attention.choose(self, company, dt);
    this.#look(dt);
    this.#feel(self, dt);
    this.#speak(self.voice, dt);
    const { gaze, lashes, smile, mouth } = this.#skeleton;
    for (const part of [gaze, lashes, smile, mouth]) part.updateMatrixWorld();
  }

  #look(dt: number): void {
    const { head, gaze } = this.#skeleton;
    this.#untilDart -= dt;
    if (this.#untilDart <= 0) {
      this.#untilDart = DART.soonest + this.#random() * DART.spread;
      this.#dart.turn = (this.#random() * 2 - 1) * DART.width;
      this.#dart.tilt = (this.#random() * 2 - 1) * DART.height;
    }
    const { turn, tilt } = this.#glance ? { turn: this.#glance.turn - head.rotation.y, tilt: this.#glance.tilt - head.rotation.x } : this.#dart;
    const share = ease(26, dt);
    gaze.rotation.y = lerp(gaze.rotation.y, clamp(turn, -EYE.widest, EYE.widest) * EYE.share, share);
    gaze.rotation.x = lerp(gaze.rotation.x, clamp(tilt, -EYE.highest, EYE.highest) * EYE.share, share);
  }

  #feel({ isWaving, isAsleep }: Neighbour, dt: number): void {
    const { lashes, smile, gaze } = this.#skeleton;
    this.#pleasedFor = isWaving || this.#glance?.at.isWaving ? SMILE_SECONDS : this.#pleasedFor - dt;
    this.#smile = lerp(this.#smile, this.#pleasedFor > 0 ? 1 : 0, ease(6, dt));
    smile.scale.set(1 + this.#smile * 0.2, 1 + this.#smile * 0.75, 1);
    this.#untilBlink -= dt;
    this.#blink += dt;
    if (this.#untilBlink <= 0) {
      this.#blink = 0;
      this.#untilBlink = this.#random() < BLINK.twice ? BLINK.seconds * 1.6 : BLINK.soonest + this.#random() * BLINK.spread;
    }
    const shut = Math.max(isAsleep ? 1 : 0, this.#smile * SQUINT, this.#blink < BLINK.seconds ? Math.sin((this.#blink / BLINK.seconds) * Math.PI) : 0);
    lashes.position.setY(EYE_HEIGHT - shut * LID.travel).setZ(shut * LID.lift);
    gaze.visible = shut < 0.6;
  }

  #speak(voice: number, dt: number): void {
    const { mouth } = this.#skeleton;
    this.#voice = lerp(this.#voice, voice, ease(20, dt));
    mouth.visible = this.#voice > 0.04;
    mouth.scale.set(0.55 + this.#voice * 0.6, 0.2 + this.#voice * 1.25, 0.5);
  }
}
