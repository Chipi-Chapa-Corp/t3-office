import { type DriveThing, isMotor, type ThingState } from "@t3-office/protocol";
import { ThingStore } from "../things/thingStore.ts";

export type Report = Pick<DriveThing, "isSouth" | "course">;

export class MotorStore {
  readonly places = new ThingStore();
  readonly #reports = new Map<string, Report>();

  setAll(things: readonly ThingState[]): void {
    this.#reports.clear();
    this.places.setAll(things.filter(({ id }) => isMotor(id)));
  }

  hear({ id, isSouth, course }: Report & Pick<DriveThing, "id">): void {
    this.#reports.set(id, { isSouth, course });
  }

  reportOn(id: string): Report | null {
    return this.#reports.get(id) ?? null;
  }
}
