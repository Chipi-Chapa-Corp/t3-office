import { smooth } from "../people/form.ts";
import { mix } from "../world/sculptor.ts";
import { FLANKS, type Flank } from "./anatomy.ts";
import type { Pose } from "./rig.ts";

export interface Senses {
  readonly night: number;
  readonly isWatched: boolean;
  readonly isPetted: boolean;
  readonly voice: number | null;
}

type Trio = [number, number, number];

const BREATH = { awake: 2.6, asleep: 4.2, swell: 0.022 } as const;
const BLINK = { every: 5.3, lasts: 0.16 } as const;
const SLOW_BLINK = { after: 3.2, every: 8.5, closes: 0.9, rests: 1.5, opens: 2.6 } as const;
const PEEKS = 0.15;
const BLISS = { lids: 0.86, comes: 1.8, lifts: 0.2, rubs: 0.16, every: 3.6 } as const;
const PUPIL = { range: 0.3, widest: 0.88 } as const;
const VOICE = { remembered: 2.2, secondEar: 0.4, head: 0.9 } as const;
const EAR = { outward: 1.1, inward: 0.45, tips: 0.12 } as const;
const HEAD_FOLLOWS = 0.4;
const HEAD_TURNS = 0.55;

const toward = (from: number, to: number, pace: number, dt: number) => mix(to, from, Math.exp(-pace * dt));
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export class Manner {
  #time = 0;
  #breath = 0;
  #watched = 0;
  #heard = 0;
  #sinceHeard = Infinity;
  #bearing = 0;
  #peek = 0;
  #bliss = 0;
  #light = 0.5;
  #head = 0;
  readonly #ears: Record<Flank, number> = { left: 0, right: 0 };

  enliven(pose: Pose, { night, isWatched, isPetted, voice }: Senses, dt: number): Pose {
    const [shut, yawn, wide] = pose.face as Trio;
    const isAsleep = shut === 1;
    this.#time += dt;
    this.#breath += (dt / (isAsleep ? BREATH.asleep : BREATH.awake)) * Math.PI * 2;
    this.#watched = isWatched && !isAsleep ? this.#watched + dt : 0;
    this.#light = toward(this.#light, night, 1.6, dt);
    this.#peek = toward(this.#peek, this.#watched > 0.6 ? 1 : 0, 3, dt);
    this.#bliss = toward(this.#bliss, isPetted && !isAsleep ? 1 : 0, BLISS.comes, dt);
    this.#listen(voice, isAsleep, dt);
    const rubs = Math.sin((this.#time / BLISS.every) * Math.PI * 2) * BLISS.rubs * this.#bliss;
    const swell = (1 + Math.sin(this.#breath)) * 0.5 * BREATH.swell;
    const [girth, height, long] = pose.girth as Trio;
    const [pitch, yaw, roll] = pose.head as Trio;
    const [risen] = pose.bun as [number];
    return {
      ...pose,
      girth: [girth * (1 + swell), height * (1 + swell * 0.4), long],
      bun: [risen * (1 + swell * 0.7)],
      head: [pitch - BLISS.lifts * this.#bliss, yaw + this.#head, roll + rubs],
      leftEar: this.#earOf(pose, "left"),
      rightEar: this.#earOf(pose, "right"),
      face: [Math.max(mix(shut, Math.min(shut, PEEKS), this.#peek), isAsleep ? 1 : this.#lidsOf(), BLISS.lids * this.#bliss), yawn, clamp(wide + (this.#light - 0.5) * PUPIL.range, 0, PUPIL.widest)],
    };
  }

  #lidsOf(): number {
    const slow = (this.#watched - SLOW_BLINK.after) % SLOW_BLINK.every;
    const content = slow < 0 ? 0 : smooth(0, SLOW_BLINK.closes, slow) * smooth(SLOW_BLINK.opens, SLOW_BLINK.rests, slow);
    const quick = this.#time % BLINK.every;
    return Math.max(content, quick < BLINK.lasts ? Math.sin((quick / BLINK.lasts) * Math.PI) : 0);
  }

  #listen(voice: number | null, isAsleep: boolean, dt: number): void {
    this.#sinceHeard = voice === null ? this.#sinceHeard + dt : 0;
    this.#bearing = voice ?? this.#bearing;
    const isListening = this.#sinceHeard < VOICE.remembered;
    this.#heard = isListening ? this.#heard + dt : 0;
    const nearer = this.#bearing > 0 ? "left" : "right";
    for (const flank of FLANKS) {
      const side = flank === "left" ? 1 : -1;
      const turned = clamp(this.#bearing * side, -EAR.inward, EAR.outward);
      this.#ears[flank] = toward(this.#ears[flank], isListening && this.#heard > (flank === nearer ? 0 : VOICE.secondEar) ? turned : 0, 14, dt);
    }
    this.#head = toward(this.#head, this.#heard > VOICE.head && !isAsleep ? clamp(this.#bearing * HEAD_FOLLOWS, -HEAD_TURNS, HEAD_TURNS) : 0, 3.5, dt);
  }

  #earOf(pose: Pose, flank: Flank): Trio {
    const [pitch, yaw, roll] = pose[`${flank}Ear`] as Trio;
    const turned = this.#ears[flank];
    const side = flank === "left" ? 1 : -1;
    return [pitch - Math.abs(turned) * EAR.tips, yaw + turned * side, roll];
  }
}
