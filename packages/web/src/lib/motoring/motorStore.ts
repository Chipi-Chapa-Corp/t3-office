import { type DriveThing, isMotor, type ThingState } from "@t3-office/protocol";
import { ThingStore } from "../things/thingStore.ts";

export type Report = Pick<DriveThing, "isSouth" | "course">;

export class MotorStore {
  readonly places: ThingStore;
  readonly #reports = new Map<string, Report>();

  constructor(now: () => number) {
    this.places = new ThingStore(now);
  }

  setAll(things: readonly ThingState[]): void {
    this.#reports.clear();
    this.places.setAll(things.filter(({ id }) => isMotor(id)));
  }

  update(thing: ThingState): void {
    this.#reports.delete(thing.id);
    this.places.update(thing);
  }

  forget(ids: readonly string[]): void {
    for (const id of ids) this.#reports.delete(id);
    this.places.forget(ids);
  }

  hear({ id, isSouth, course }: Report & Pick<DriveThing, "id">): void {
    this.#reports.set(id, { isSouth, course });
  }

  reportOn(id: string): Report | null {
    return this.#reports.get(id) ?? null;
  }
}
