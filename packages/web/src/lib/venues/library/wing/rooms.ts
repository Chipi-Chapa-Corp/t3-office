import * as THREE from "three";
import type { LiveRoom } from "../../venue.ts";
import { booksAt, EVERY_SIDE, LAMP_UP, plus, RISING, type Rising, SLOTS, wallAt, type WingPart } from "./furnishWing.ts";
import { type Look, lookOf } from "./look.ts";
import { clockHeight, CORNER } from "./moodModels.ts";
import type { Theme } from "./mood.ts";
import { CEILING, DOOR, SHELF, SIDES, turnOf } from "./plan.ts";
import { type Path } from "./sentence.ts";
import type { Walk } from "./walk.ts";

const SEEN = 0.12;
const BURIED: Readonly<Record<Rising, number>> = { drifts: 0.35, candles: 0.42, clocks: 2.15, stacks: 0.85, dust: 0.95 };
const THEME_OF: Readonly<Record<Rising, Theme>> = { drifts: "cold", candles: "fire", clocks: "time", stacks: "many", dust: "old" };
const BLANK = 0xf4e9cf;
const TOP = SHELF.foot + SHELF.rows * SHELF.pitch;

type Stage = Pick<LiveRoom<WingPart>, "move" | "pose" | "show" | "signal" | "shine">;

function risen(strength: number): number {
  return 1 - (1 - strength) ** 2;
}

export class Rooms {
  readonly #stage: Stage;
  readonly #matrix = new THREE.Matrix4();
  readonly #spin = new THREE.Quaternion();
  readonly #angles = new THREE.Euler();
  #looks: Look[] = [];

  constructor(stage: Stage) {
    this.#stage = stage;
  }

  get here(): Look {
    return this.#looks[0]!;
  }

  lay(walk: Walk): void {
    this.#looks = SLOTS.map((_, slot) => lookOf(this.#pathIn(walk, slot)));
    this.#looks.forEach((look, slot) => this.#dress(look, slot));
  }

  #pathIn(walk: Walk, slot: number): Path {
    if (slot === 0) return walk.path;
    return walk.beyond(slot - 1)?.path ?? [];
  }

  #dress({ mood, bindings, ceiling, lamp, glow }: Look, slot: number): void {
    const at = SLOTS[slot]!;
    const stage = this.#stage;
    const isTall = ceiling > CEILING.usual + 0.05;
    for (let bay = 0; bay < SIDES * 2; bay += 1) {
      stage.move(`books-${slot}-${bay}`, { ...booksAt(slot, bay), tint: bindings });
      stage.show(`books-${slot}-${bay}`, mood.quiet < 0.3 + ((bay * 5) % 12) / 17);
    }
    for (const side of EVERY_SIDE) {
      stage.move(`upper-${slot}-${side}`, { ...wallAt("wing_upper", slot, side), tint: bindings });
      stage.show(`upper-${slot}-${side}`, isTall);
      const vines = wallAt("wing_growth", slot, side);
      const long = risen(mood.green);
      stage.move(`growth-${slot}-${side}`, { ...vines, at: plus(vines.at, [0, TOP * (1 - long), 0]), scale: [1, long, 1] });
      stage.show(`growth-${slot}-${side}`, mood.green > SEEN);
    }
    stage.move(`crown-${slot}`, { asset: "wing_crown", at: plus(at, [0, ceiling, 0]) });
    stage.signal(`lamp-${slot}`, lamp, glow);
    stage.shine(slot, glow * (slot === 0 ? 2.2 : 1.6));
    stage.show(`water-${slot}`, mood.sea > SEEN);
    stage.move(`water-${slot}`, { asset: "wing_water", at: plus(at, [0, -0.03 + 0.05 * risen(mood.sea), 0]) });
    stage.show(`stars-${slot}`, mood.night > SEEN);
    stage.move(`stars-${slot}`, { asset: "wing_stars", at: plus(at, [0, ceiling - 0.02, 0]) });
    for (const part of RISING) {
      const strength = mood[THEME_OF[part]];
      stage.show(`${part}-${slot}`, strength > SEEN);
      stage.move(`${part}-${slot}`, { asset: `wing_${part}`, at: plus(at, [0, -BURIED[part] * (1 - risen(strength)), 0]) });
    }
  }

  hang(side: number, closed: number): void {
    const part = `page-${side}` as const;
    this.#stage.show(part, closed > 0.005);
    this.#stage.signal(part, BLANK, 0);
    const [across, , out] = SLOTS[side + 1]!;
    this.#place([across / 2, DOOR.height - 0.04, out / 2], [0, turnOf(side), 0], [1, Math.max(0.01, closed * DOOR.height), 1]);
    this.#stage.pose(part, this.#matrix);
  }

  sway(clock: number): void {
    const { mood, swing } = this.here;
    const lean = Math.sin(clock * 1.1) * (0.012 + 0.16 * swing);
    this.#place([0, LAMP_UP + 6, 0], [Math.cos(clock * 0.83) * 0.1 * swing, 0, lean / 2]);
    this.#matrix.multiply(new THREE.Matrix4().makeTranslation(0, -6, 0));
    this.#stage.pose("lamp-0", this.#matrix);
    if (mood.sea > SEEN) {
      this.#place([0, -0.03 + risen(mood.sea) * (0.05 + 0.014 * Math.sin(clock * 0.9)), 0], [Math.sin(clock * 0.9) * 0.004, 0, Math.cos(clock * 0.7) * 0.004]);
      this.#stage.pose("water-0", this.#matrix);
    }
    for (const corner of EVERY_SIDE) this.#swingPendulum(corner, clock, mood.time);
  }

  #swingPendulum(corner: number, clock: number, strength: number): void {
    const part = `pendulum-${corner}` as const;
    this.#stage.show(part, strength > SEEN);
    if (strength <= SEEN) return;
    const angle = turnOf(corner);
    const from = CORNER - 0.09;
    const up = clockHeight(corner) - 0.55 - BURIED.clocks * (1 - risen(strength));
    this.#place([Math.cos(angle) * from, up, -Math.sin(angle) * from], [0, angle - Math.PI / 2, Math.sin(clock * Math.PI) * 0.09]);
    this.#stage.pose(part, this.#matrix);
  }

  #place(at: readonly [number, number, number], turn: readonly [number, number, number], scale: readonly [number, number, number] = [1, 1, 1]): void {
    this.#spin.setFromEuler(this.#angles.set(turn[0], turn[1], turn[2], "YXZ"));
    this.#matrix.compose(new THREE.Vector3(...at), this.#spin, new THREE.Vector3(...scale));
  }
}
