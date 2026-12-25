import type { Skeleton } from "../people/skeleton.ts";

const JOINTS = [
  "body", "spine", "neck", "head", "leftArm", "rightArm", "leftElbow", "rightElbow", "leftWrist", "rightWrist", "leftFingers", "rightFingers",
  "leftThumb", "rightThumb", "leftLeg", "rightLeg", "leftKnee", "rightKnee", "leftAnkle", "rightAnkle",
] as const satisfies readonly (keyof Skeleton)[];
const HEAD = 8;
const FRAME = HEAD + JOINTS.length * 4;
const FRAMES_A_SECOND = 30;

export interface Presence {
  readonly at: readonly [across: number, up: number, out: number];
  readonly size: number;
  readonly turn: number;
}

export class Moves {
  readonly #frames: Float32Array;
  readonly #clocks: Float64Array;
  readonly #room: number;
  #next = 0;

  constructor(seconds: number) {
    this.#room = Math.ceil(seconds * FRAMES_A_SECOND) + 2;
    this.#frames = new Float32Array(this.#room * FRAME);
    this.#clocks = new Float64Array(this.#room).fill(-Infinity);
  }

  record(clock: number, at: Presence["at"], turn: number, skeleton: Skeleton): void {
    const last = this.#clocks[(this.#next + this.#room - 1) % this.#room]!;
    if (clock - last < 1 / FRAMES_A_SECOND) return;
    const start = this.#next * FRAME;
    this.#frames.set([...at, skeleton.root.scale.y, ...skeleton.body.position.toArray(), turn], start);
    JOINTS.forEach((joint, i) => skeleton[joint].quaternion.toArray(this.#frames as unknown as number[], start + HEAD + i * 4));
    this.#clocks[this.#next] = clock;
    this.#next = (this.#next + 1) % this.#room;
  }

  at(clock: number): Presence | null {
    const frame = this.#frameAt(clock);
    if (!frame) return null;
    const { from, to, share } = frame;
    const between = (i: number) => this.#frames[from + i]! + (this.#frames[to + i]! - this.#frames[from + i]!) * share;
    return { at: [between(0), between(1), between(2)], size: between(3), turn: this.#frames[(share < 0.5 ? from : to) + 7]! };
  }

  replay(clock: number, skeleton: Skeleton): void {
    const frame = this.#frameAt(clock);
    if (!frame) return;
    const { from, to, share } = frame;
    const between = (i: number) => this.#frames[from + i]! + (this.#frames[to + i]! - this.#frames[from + i]!) * share;
    skeleton.body.position.set(between(4), between(5), between(6));
    JOINTS.forEach((joint, i) => {
      const at = HEAD + i * 4;
      const { quaternion } = skeleton[joint];
      quaternion.fromArray(this.#frames as unknown as number[], from + at);
      const [x, y, z, w] = quaternion.toArray() as [number, number, number, number];
      quaternion.fromArray(this.#frames as unknown as number[], to + at);
      const side = x * quaternion.x + y * quaternion.y + z * quaternion.z + w * quaternion.w < 0 ? -1 : 1;
      const mix = (a: number, b: number) => a + (b * side - a) * share;
      quaternion.set(mix(x, quaternion.x), mix(y, quaternion.y), mix(z, quaternion.z), mix(w, quaternion.w)).normalize();
    });
  }

  #frameAt(clock: number): { readonly from: number; readonly to: number; readonly share: number } | null {
    for (let back = 1; back < this.#room; back += 1) {
      const to = (this.#next + this.#room - back) % this.#room;
      const from = (to + this.#room - 1) % this.#room;
      const [before, after] = [this.#clocks[from]!, this.#clocks[to]!];
      if (after < clock || before === -Infinity) return null;
      if (before <= clock) return { from: from * FRAME, to: to * FRAME, share: (clock - before) / (after - before) };
    }
    return null;
  }
}
