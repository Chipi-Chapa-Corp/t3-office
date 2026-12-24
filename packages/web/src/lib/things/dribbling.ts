import * as THREE from "three";
import type { BearerBody } from "./bearerBody.ts";
import { grasp } from "./holding.ts";
import type { Dribble, Grip } from "./thing.ts";

const WALKING = 0.7;
const NOTICES = 12;
const TAKES_SECONDS = 0.16;
const AT_HAND = 0.5;
const CATCHES = 0.13;
const HAND_FOLLOWS = 0.72;
const SPINS = 5;
const RIGHT = -1;
const ON_TOP: Grip = { at: [0, 0, 0], palm: [0, -1, 0], fingers: null, fold: 0.1 };

const at = new THREE.Vector3();
const held = { at: new THREE.Vector3(), turn: new THREE.Quaternion(), size: new THREE.Vector3() };
const turn = new THREE.Euler(0, 0, 0, "YXZ");
const loose = new THREE.Quaternion();
const top = new THREE.Matrix4();

export class Dribbling {
  readonly #dribble: Dribble;
  #share = 0;
  #beat = AT_HAND;
  #pace = 0;
  #spun = 0;

  constructor(dribble: Dribble) {
    this.#dribble = dribble;
  }

  get share(): number {
    return this.#share;
  }

  step(distance: number, dt: number, isWanted: boolean): boolean {
    this.#pace += (distance / Math.max(dt, 1e-3) - this.#pace) * (1 - Math.exp(-dt * NOTICES));
    const isWalking = isWanted && this.#pace > WALKING;
    const isCaught = !isWanted || (!isWalking && Math.abs(this.#beat - AT_HAND) < CATCHES);
    if (isCaught) {
      this.#share = Math.max(0, this.#share - dt / TAKES_SECONDS);
      if (this.#share === 0) this.#beat = AT_HAND;
      return false;
    }
    this.#share = Math.min(1, this.#share + dt / TAKES_SECONDS);
    this.#spun += dt * SPINS;
    const before = this.#beat;
    this.#beat = (before + dt / this.#dribble.seconds) % 1;
    return this.#beat < before;
  }

  pose(body: BearerBody, yaw: number, isInsideHead: boolean, matrix: THREE.Matrix4): void {
    if (this.#share === 0) return;
    const { hand, radius, beside, seenBeside } = this.#dribble;
    const [side, ahead] = isInsideHead ? seenBeside : [beside[0] - body.girth.aside - body.girth.hem, beside[1]];
    const height = 1 - (2 * this.#beat - 1) ** 2;
    const { position } = body.gait.root;
    const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
    at.set(position.x + side * cos + ahead * sin, position.y + THREE.MathUtils.lerp(radius, hand, height), position.z - side * sin + ahead * cos);
    matrix.decompose(held.at, held.turn, held.size);
    held.turn.slerp(loose.setFromEuler(turn.set(this.#spun, yaw, 0)), this.#share);
    matrix.compose(held.at.lerp(at, this.#share), held.turn, held.size);
    at.setY(position.y + THREE.MathUtils.lerp(radius, hand, Math.max(HAND_FOLLOWS, height)) + radius);
    grasp(body, RIGHT, top.makeTranslation(at), ON_TOP, this.#share);
  }
}
