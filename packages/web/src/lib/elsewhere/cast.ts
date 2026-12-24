import * as THREE from "three";
import type { Crowd, Person } from "../people/crowd.ts";
import type { Figure } from "./elsewhere.ts";

interface Actor {
  readonly look: string;
  readonly person: Person;
}

const lookOf = (figure: Figure, lookOfGuest: (guest: string) => string): string => ("wears" in figure ? figure.wears : lookOfGuest(figure.like));

const [turned, sized] = [new THREE.Quaternion(), new THREE.Vector3()];

export class Cast {
  readonly #figures = new Map<string, Figure>();
  readonly #actors = new Map<string, Actor>();

  set(key: string, figure: Figure | null): void {
    if (figure) this.#figures.set(key, figure);
    else this.#figures.delete(key);
  }

  step(crowd: Crowd, stance: THREE.Matrix4, lookOfGuest: (guest: string) => string): void {
    for (const [key, { look, person }] of this.#actors) {
      const figure = this.#figures.get(key);
      if (figure && lookOf(figure, lookOfGuest) === look) continue;
      person.leave();
      this.#actors.delete(key);
    }
    for (const [key, figure] of this.#figures) {
      const look = lookOf(figure, lookOfGuest);
      const actor = this.#actors.get(key) ?? { look, person: crowd.enter(look, () => undefined) };
      this.#actors.set(key, actor);
      const { skeleton } = actor.person;
      skeleton.root.matrix.multiplyMatrices(stance, figure.place).decompose(skeleton.root.position, turned, sized);
      skeleton.root.quaternion.copy(turned);
      skeleton.root.scale.copy(sized);
      figure.bend?.(skeleton);
      skeleton.root.updateMatrixWorld(true);
    }
  }

  dispose(): void {
    for (const { person } of this.#actors.values()) person.leave();
    this.#actors.clear();
  }
}
