import { ACTIVITIES, JOINTS } from "./format.ts";
import type { Reader } from "./reader.ts";
import type { Batch } from "./twinBatch.ts";
import { compose, multiply } from "./twinMath.ts";
import { Quat, Vec } from "./twinVector.ts";
import { Worker, type Activity, type ArmBones } from "./twinWorker.ts";

const HEAD = 2;
const LEFT_SHOULDER = 7;
const ARM_JOINTS = 5;
const EMBLEM = 17;
const REACH = 3.5;

interface Joint {
  readonly parent: number;
  readonly before: Float32Array;
  readonly position: Vec;
  readonly scale: Vec;
}

interface Leaf {
  readonly joint: number;
  readonly batch: number;
  readonly slot: number;
  readonly offset: Float32Array;
}

interface Screen {
  readonly batch: number;
  readonly slot: number;
  readonly emissive: Float32Array;
}

const worlds = Array.from({ length: JOINTS.length + 2 }, () => new Float32Array(16));
const local = new Float32Array(16);
const between = new Float32Array(16);
const turn = new Quat();

export class Agent {
  readonly #activity: Activity;
  readonly #x: number;
  readonly #z: number;
  readonly #joints: readonly Joint[];
  readonly #leaves: readonly Leaf[];
  readonly #screens: readonly Screen[];
  readonly #chair: {
    readonly x: number;
    readonly z: number;
    readonly scale: number;
    readonly seatLift: number;
    readonly turn: number;
    readonly rollDirection: number;
  };
  readonly #worker: Worker;

  constructor(reader: Reader) {
    const f64 = () => reader.f64();
    const vector = () => new Vec(f64(), f64(), f64());
    this.#activity = ACTIVITIES[reader.u32()]!;
    this.#x = f64();
    this.#z = f64();
    const seat = {
      seed: f64(),
      z: f64(),
      rotY: f64(),
      seatToDesk: f64(),
      chairBehindSeat: f64(),
      rootY: f64(),
      deskScaleX: f64(),
      deskScaleZ: f64(),
      robotScale: f64(),
      hasSideMonitors: f64() === 1,
    };
    this.#chair = { x: f64(), z: f64(), scale: f64(), seatLift: f64(), turn: f64(), rollDirection: f64() };
    this.#joints = JOINTS.map(() => {
      const parent = reader.i32();
      if (parent === -2) return { parent: 0, before: new Float32Array(16), position: new Vec(), scale: new Vec() };
      return { parent, before: reader.floats(16), position: vector(), scale: vector() };
    });
    this.#leaves = reader.list(() => ({ joint: reader.u32(), batch: reader.u32(), slot: reader.u32(), offset: reader.floats(16) }));
    this.#screens = reader.list(() => ({ batch: reader.u32(), slot: reader.u32(), emissive: reader.floats(3) }));
    const bonesOf = (shoulder: number): ArmBones => ({
      shoulder: this.#joints[shoulder]!.position,
      upper: -this.#joints[shoulder + 1]!.position.y,
      lower: -this.#joints[shoulder + 2]!.position.y,
    });
    this.#worker = new Worker({ ...seat, head: this.#joints[HEAD]!.position }, [
      bonesOf(LEFT_SHOULDER),
      bonesOf(LEFT_SHOULDER + ARM_JOINTS),
    ]);
  }

  jointOfLeaf(leaf: number): number {
    return this.#leaves[leaf]!.joint;
  }

  isSeen(planes: Float32Array): boolean {
    for (let at = 0; at < 24; at += 4) {
      if (planes[at]! * this.#x + planes[at + 1]! + planes[at + 2]! * this.#z + planes[at + 3]! < -REACH) return false;
    }
    return true;
  }

  step(dt: number, time: number, batches: readonly Batch[]): void {
    const worker = this.#worker;
    const activity = this.#activity;
    worker.step(dt, activity);
    const emblemYaw = time * (activity === "typing" ? 5.4 : activity === "failed" ? 7.5 : 0.9);
    const joints = this.#joints;
    for (let index = 0; index < joints.length; index += 1) {
      const { parent, before, position, scale } = joints[index]!;
      const at = index === 0 ? worker.root : index === 1 ? worker.body : position;
      const { x, y, z, w } = this.#turnOf(index, emblemYaw);
      compose(local, at.x, index === HEAD ? worker.headY : at.y, at.z, x, y, z, w, scale.x, scale.y, scale.z);
      if (index === 0) multiply(worlds[0]!, before, local);
      else {
        multiply(between, worlds[parent]!, before);
        multiply(worlds[index]!, between, local);
      }
    }
    const chair = this.#chair;
    const { scale } = chair;
    const z = chair.z + worker.scoot.at * chair.rollDirection;
    turn.aroundY(chair.turn);
    compose(worlds[JOINTS.length]!, chair.x, 0, z, turn.x, turn.y, turn.z, turn.w, scale, scale, scale);
    turn.aroundY(chair.turn + worker.turned);
    const lift = (chair.seatLift + worker.bounce.at / scale) * scale;
    compose(worlds[JOINTS.length + 1]!, chair.x, lift, z, turn.x, turn.y, turn.z, turn.w, scale, scale, scale);
    const leaves = this.#leaves;
    for (let index = 0; index < leaves.length; index += 1) {
      const { joint, batch, slot, offset } = leaves[index]!;
      multiply(local, worlds[joint]!, offset);
      batches[batch]!.place(slot, local);
    }

    const glow =
      activity === "failed"
        ? 0.65 + Math.abs(Math.sin(time * 16)) * 0.75
        : activity === "typing"
          ? 1.05 + Math.sin(time * 18) * 0.24
          : activity === "waiting"
            ? 0.8
            : 0.72;
    for (const { batch, slot, emissive } of this.#screens) {
      batches[batch]!.paint(slot, emissive[0]! * glow, emissive[1]! * glow, emissive[2]! * glow);
    }
  }

  #turnOf(joint: number, emblemYaw: number): Quat {
    const worker = this.#worker;
    if (joint === 0) return turn.aroundY(worker.rootYaw);
    if (joint === 1) return worker.bodyTurn;
    if (joint === HEAD) return worker.headTurn;
    if (joint < 5) return turn.aroundX(worker.thigh);
    if (joint < LEFT_SHOULDER) return turn.aroundX(worker.knees[joint - 5]!);
    if (joint === EMBLEM) return turn.aroundY(emblemYaw);
    const arm = worker.arms[joint < LEFT_SHOULDER + ARM_JOINTS ? 0 : 1];
    const part = (joint - LEFT_SHOULDER) % ARM_JOINTS;
    return part === 0 ? arm.shoulder : part === 1 ? arm.elbow : part === 2 ? arm.hand : part === 3 ? arm.index : arm.fingers;
  }
}
