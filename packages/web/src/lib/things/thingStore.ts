import type { ThingPlace, ThingRequest, ThingState } from "@t3-office/protocol";

export class ThingStore {
  readonly #places = new Map<string, ThingPlace>();
  #version = 0;

  get version(): number {
    return this.#version;
  }

  setAll(things: readonly ThingState[]): void {
    this.#places.clear();
    for (const { id, place } of things) this.#places.set(id, place);
    this.#version += 1;
  }

  update({ id, place }: ThingState): void {
    this.#places.set(id, place);
    this.#version += 1;
  }

  forget(ids: readonly string[]): void {
    for (const id of ids) this.#places.delete(id);
    this.#version += 1;
  }

  expect(request: ThingRequest, selfId: string): void {
    const { id } = request;
    if (request.type === "put_thing") this.update({ id, place: { ...request, type: "left", since: 0 } });
    else this.update({ id, place: { type: "held", by: selfId, isUsed: request.isUsed } });
  }

  get(id: string): ThingPlace | null {
    return this.#places.get(id) ?? null;
  }

  heldBy(avatarId: string): { readonly id: string; readonly isUsed: boolean } | null {
    for (const [id, place] of this.#places) if (place.type === "held" && place.by === avatarId) return { id, isUsed: place.isUsed };
    return null;
  }

  entries(): IterableIterator<[string, ThingPlace]> {
    return this.#places.entries();
  }
}
