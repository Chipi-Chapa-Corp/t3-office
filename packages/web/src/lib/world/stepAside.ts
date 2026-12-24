import * as THREE from "three";

const WIDE_FROM: ReadonlyMap<string, number> = new Map([["lamp", 0.78], ["parasol", 0.72], ["bird_house", 0.78], ["lantern", 0.6], ["litter_bin", 0], ["hydrant", 0], ["mailbox", 0], ["poster_column", 0], ["pavement_menu", 0]]);
const STAYS_WHOLE: ReadonlySet<string> = new Set(["cafe_set", "bench"]);
export const UNCUT = -1;
const POLE = 0.06;
const PERSON = { height: 1.75, halfWidth: 0.3 } as const;
const CLEARLY_PAST = 0.55;
const CLOSEST = 0.15;
const SECONDS = 0.16;

export class Bystander {
  readonly #foot: THREE.Vector3;
  readonly #halfWidth: number;
  readonly #height: number;
  readonly #wideFrom: number;
  #isAside = false;
  #size = 1;

  constructor(foot: THREE.Vector3, halfWidth: number, height: number, wideFrom: number) {
    this.#foot = foot;
    this.#halfWidth = halfWidth;
    this.#height = height;
    this.#wideFrom = wideFrom * height;
  }

  get size(): number {
    return this.#size * this.#size * (3 - 2 * this.#size);
  }

  react(eye: THREE.Vector3, focus: THREE.Vector3, isWatching: boolean, dt: number): boolean {
    this.#isAside = isWatching && this.#isHiding(eye, focus, this.#isAside ? CLEARLY_PAST : 0);
    const before = this.#size;
    this.#size = THREE.MathUtils.clamp(before + ((this.#isAside ? -1 : 1) * dt) / SECONDS, 0, 1);
    return this.#size !== before;
  }

  #isHiding(eye: THREE.Vector3, focus: THREE.Vector3, margin: number): boolean {
    const [dx, dz] = [focus.x - eye.x, focus.z - eye.z];
    const reach = Math.hypot(dx, dz);
    const [x, z] = [this.#foot.x - eye.x, this.#foot.z - eye.z];
    const along = (x * dx + z * dz) / reach;
    const beside = Math.abs(x * dz - z * dx) / reach;
    const isInFront = (halfWidth: number, from: number) => {
      const aslant = Math.max(0, beside - PERSON.halfWidth - margin);
      if (along < 0 || aslant > halfWidth) return false;
      const nearest = along - Math.sqrt(halfWidth ** 2 - aslant ** 2);
      if (nearest > reach - CLOSEST + margin) return false;
      const share = THREE.MathUtils.clamp(nearest / reach, 0, 1);
      const feet = THREE.MathUtils.lerp(eye.y, focus.y, share) - this.#foot.y;
      return feet < this.#height + margin && feet + PERSON.height * share > from - margin;
    };
    return isInFront(POLE, 0) || isInFront(this.#halfWidth, this.#wideFrom);
  }
}

export const isLeftWhole = (asset: string) => WIDE_FROM.has(asset) || STAYS_WHOLE.has(asset);

export function bystanderAt(asset: string, box: THREE.Box3, matrix: THREE.Matrix4): Bystander | null {
  const wideFrom = WIDE_FROM.get(asset);
  if (wideFrom === undefined) return null;
  const size = box.getSize(new THREE.Vector3()).multiply(new THREE.Vector3().setFromMatrixScale(matrix));
  return new Bystander(new THREE.Vector3().setFromMatrixPosition(matrix), Math.max(size.x, size.z) / 2, size.y, wideFrom);
}
