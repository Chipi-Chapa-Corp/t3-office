import * as THREE from "three";
import type { Crowd, Person } from "../people/crowd.ts";
import { mimic, type Skeleton } from "../people/skeleton.ts";
import type { Figure } from "./elsewhere.ts";

export interface Original {
  readonly look: string;
  readonly skeleton: Skeleton;
}

interface Actor {
  readonly look: string;
  readonly person: Person;
}

type OriginalOf = (guest: string) => Original | undefined;

const originalFor = (figure: Figure, originalOf: OriginalOf): Original | { readonly look: string; readonly skeleton: null } | undefined =>
  "wears" in figure ? { look: figure.wears, skeleton: null } : originalOf(figure.like);

const [turned, sized] = [new THREE.Quaternion(), new THREE.Vector3()];

export class Cast {
  readonly #figures = new Map<string, Figure>();
  readonly #actors = new Map<string, Actor>();

  set(key: string, figure: Figure | null): void {
    if (figure) this.#figures.set(key, figure);
    else this.#figures.delete(key);
  }

  step(crowd: Crowd, stance: THREE.Matrix4, originalOf: OriginalOf): void {
    for (const [key, { look, person }] of this.#actors) {
      const figure = this.#figures.get(key);
      if (figure && originalFor(figure, originalOf)?.look === look) continue;
      person.leave();
      this.#actors.delete(key);
    }
    for (const [key, figure] of this.#figures) {
      const original = originalFor(figure, originalOf);
      if (!original) continue;
      const { look } = original;
      const actor = this.#actors.get(key) ?? { look, person: crowd.enter(look, () => undefined) };
      this.#actors.set(key, actor);
      const { skeleton } = actor.person;
      skeleton.root.matrix.multiplyMatrices(stance, figure.place).decompose(skeleton.root.position, turned, sized);
      skeleton.root.quaternion.copy(turned);
      skeleton.root.scale.copy(sized);
      if (figure.bend) figure.bend(skeleton);
      else if (original.skeleton) {
        mimic(original.skeleton, skeleton);
        skeleton.root.scale.multiply(original.skeleton.root.scale);
      }
      skeleton.root.updateMatrixWorld(true);
    }
  }

  dispose(): void {
    for (const { person } of this.#actors.values()) person.leave();
    this.#actors.clear();
  }
}
