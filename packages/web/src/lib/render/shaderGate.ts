import type * as THREE from "three";

export class ShaderGate {
  readonly #compile: (drawables: readonly THREE.Object3D[]) => Promise<void> | null;
  readonly #requested = new WeakSet<THREE.Object3D>();
  readonly #compiled = new WeakSet<THREE.Object3D>();

  constructor(compile: (drawables: readonly THREE.Object3D[]) => Promise<void> | null) {
    this.#compile = compile;
  }

  readonly isOpenFor = (drawable: THREE.Object3D): boolean => this.#compiled.has(drawable);

  request(drawables: readonly THREE.Object3D[]): Promise<void> | null {
    const fresh = drawables.filter((drawable) => !this.#requested.has(drawable));
    if (fresh.length === 0) return null;
    for (const drawable of fresh) this.#requested.add(drawable);
    const open = () => {
      for (const drawable of fresh) this.#compiled.add(drawable);
    };
    const compiling = this.#compile(fresh);
    if (compiling) return compiling.then(open);
    open();
    return null;
  }
}
